import { applyReservation, decideReservation, estimateReserveTokens, freshCounters, freshGlobal, normalizeConfig, pruneActiveUsers, rolloverCounters, rolloverGlobal, settleReservation, toInt, type QuotaConfig, type UsageCounters, type GlobalUsage } from './quota.ts';

export interface Env {
  QUOTA_DO: DurableObjectNamespace;
  FIREBASE_PROJECT_ID: string;
  SORA_OWNER_UIDS?: string;
  SORA_OWNER_EMAILS?: string;
  ALLOWED_ORIGINS?: string;
  DEFAULT_PROVIDER?: string;
  DEFAULT_GEMINI_MODEL?: string;
  GEMINI_API_KEY?: string; // secret
  DAILY_LIMIT_TOKENS?: string;
  WEEKLY_LIMIT_TOKENS?: string;
  MONTHLY_LIMIT_TOKENS?: string;
  GLOBAL_MONTHLY_BUDGET_TOKENS?: string;
  RESERVED_CAPACITY_TOKENS?: string;
  MIN_USER_ALLOCATION_TOKENS?: string;
  MAX_REQUEST_TOKENS?: string;
  MAX_CONCURRENT_PER_USER?: string;
  REQUESTS_PER_MINUTE?: string;
  ALLOCATION_PERIOD_DAYS?: string;
}

type AuthUser = { uid: string; email?: string; owner: boolean; token: string };

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...extraHeaders } });
}

function getAllowedOrigin(req: Request, env: Env): string | null {
  const origin = req.headers.get('Origin');
  if (!origin) return null;
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (allowed.includes(origin)) return origin;
  return null;
}

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = getAllowedOrigin(req, env);
  return origin ? {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type',
    'access-control-max-age': '86400',
    'vary': 'Origin'
  } : { vary: 'Origin' };
}

function parseConfig(env: Env): QuotaConfig {
  return normalizeConfig({
    dailyLimitTokens: toInt(env.DAILY_LIMIT_TOKENS, 20000),
    weeklyLimitTokens: toInt(env.WEEKLY_LIMIT_TOKENS, 100000),
    monthlyLimitTokens: toInt(env.MONTHLY_LIMIT_TOKENS, 300000),
    globalMonthlyBudgetTokens: toInt(env.GLOBAL_MONTHLY_BUDGET_TOKENS, 5000000),
    reservedCapacityTokens: toInt(env.RESERVED_CAPACITY_TOKENS, 250000),
    minUserAllocationTokens: toInt(env.MIN_USER_ALLOCATION_TOKENS, 5000),
    maxRequestTokens: toInt(env.MAX_REQUEST_TOKENS, 4000),
    maxConcurrentPerUser: toInt(env.MAX_CONCURRENT_PER_USER, 2),
    requestsPerMinute: toInt(env.REQUESTS_PER_MINUTE, 20),
    allocationPeriodDays: toInt(env.ALLOCATION_PERIOD_DAYS, 30)
  });
}

function base64UrlDecode(input: string): Uint8Array {
  const pad = '='.repeat((4 - (input.length % 4)) % 4);
  const b64 = (input + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
function decodeJwtPart(part: string): any { return JSON.parse(new TextDecoder().decode(base64UrlDecode(part))); }

async function verifyFirebaseIdToken(token: string, env: Env): Promise<AuthUser> {
  const projectId = (env.FIREBASE_PROJECT_ID || '').trim();
  if (!projectId) throw new Error('SERVER_MISCONFIGURED');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('INVALID_TOKEN');
  const header = decodeJwtPart(parts[0]);
  const payload = decodeJwtPart(parts[1]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new Error('INVALID_TOKEN');
  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) throw new Error('INVALID_TOKEN');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('INVALID_TOKEN');
  if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('INVALID_TOKEN');
  if (typeof payload.exp !== 'number' || payload.exp <= now) throw new Error('TOKEN_EXPIRED');
  if (typeof payload.iat !== 'number' || payload.iat > now + 300) throw new Error('INVALID_TOKEN');
  if (payload.auth_time && (typeof payload.auth_time !== 'number' || payload.auth_time > now + 300)) throw new Error('INVALID_TOKEN');

  // Verify signature using Google's public JWKs for Firebase session tokens.
  const jwksRes = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { cf: { cacheTtl: 3600, cacheEverything: true } as any });
  if (!jwksRes.ok) throw new Error('AUTH_VERIFY_UNAVAILABLE');
  const jwks = await jwksRes.json() as { keys?: Array<JsonWebKey & { kid?: string }> };
  const jwk = (jwks.keys ?? []).find(k => k.kid === header.kid);
  if (!jwk) throw new Error('INVALID_TOKEN');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const sig = base64UrlDecode(parts[2]);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, data);
  if (!ok) throw new Error('INVALID_TOKEN');

  const uid = String(payload.sub);
  const email = typeof payload.email === 'string' ? payload.email : undefined;
  const owner = isOwner(uid, email, payload, env);
  return { uid, email, owner, token };
}

function isOwner(uid: string, email: string | undefined, payload: any, env: Env): boolean {
  if (payload?.owner === true || payload?.role === 'owner') return true;
  const uids = (env.SORA_OWNER_UIDS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const emails = (env.SORA_OWNER_EMAILS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  if (uids.includes(uid)) return true;
  if (email && emails.includes(email.toLowerCase())) return true;
  return false;
}

async function requireAuth(req: Request, env: Env): Promise<AuthUser> {
  const auth = req.headers.get('Authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) throw new Error('AUTH_REQUIRED');
  return verifyFirebaseIdToken(m[1].trim(), env);
}

function getQuotaStub(env: Env) {
  const id = env.QUOTA_DO.idFromName('global');
  return env.QUOTA_DO.get(id);
}

async function readJson<T>(req: Request): Promise<T> {
  const text = await req.text();
  if (!text) return {} as T;
  if (text.length > 40_000) throw new Error('REQUEST_TOO_LARGE');
  return JSON.parse(text) as T;
}

async function getEffectiveConfig(env: Env): Promise<QuotaConfig> {
  const envCfg = parseConfig(env);
  try {
    const stub = getQuotaStub(env);
    const res = await stub.fetch('https://quota/admin/config');
    if (!res.ok) return envCfg;
    const data = await res.json() as any;
    if (data?.config) return normalizeConfig({ ...envCfg, ...data.config });
  } catch {}
  return envCfg;
}


function sanitizePrompt(input: unknown, max = 12_000): string {
  const s = typeof input === 'string' ? input : '';
  return s.trim().slice(0, max);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    try {
      if (url.pathname === '/health') {
        return json({ ok: true, service: 'sora-ai-gateway', configured: Boolean((env.GEMINI_API_KEY||'').trim()) && Boolean((env.FIREBASE_PROJECT_ID||'').trim()) }, 200, cors);
      }

      if (url.pathname === '/v1/ai/generate' && req.method === 'POST') {
        const user = await requireAuth(req, env);
        const body = await readJson<any>(req);
        const prompt = sanitizePrompt(body.prompt, 12_000);
        const system = sanitizePrompt(body.system, 4_000);
        if (!prompt) return json({ error: 'INVALID_REQUEST', message: 'prompt is required' }, 400, cors);

        const cfg = await getEffectiveConfig(env);
        const requestedMaxOutputTokens = toInt(body.maxOutputTokens, Math.min(1024, cfg.maxRequestTokens), 128, cfg.maxRequestTokens);
        const estimatedTokens = estimateReserveTokens({ prompt, system, requestedMaxOutputTokens, config: cfg });
        const requestId = String(body.requestId || '').trim().slice(0, 80) || crypto.randomUUID();

        const stub = getQuotaStub(env);
        // Reserve atomically in DO (idempotent by requestId).
        const reserveRes = await stub.fetch('https://quota/reserve', { method: 'POST', body: JSON.stringify({ uid: user.uid, requestId, estimatedTokens, config: cfg, now: Date.now() }) });
        const reserve = await reserveRes.json() as any;
        if (!reserveRes.ok || !reserve.allowed) {
          const status = reserve.reason === 'RATE_LIMIT' || reserve.reason === 'CONCURRENCY' ? 429 : 429;
          return json({ error: reserve.reason || 'QUOTA_DENIED', requestId, ...reserve }, status, cors);
        }

        let providerText = '';
        let actualTokens = 0;
        let providerError: string | null = null;
        try {
          const model = (env.DEFAULT_GEMINI_MODEL || 'gemini-2.5-flash').trim();
          const apiKey = (env.GEMINI_API_KEY || '').trim();
          if (!apiKey) throw new Error('PROVIDER_NOT_CONFIGURED');
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 30_000);
          const gemRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: system ? `${system}\n\n${prompt}` : prompt }] }],
              generationConfig: { maxOutputTokens: requestedMaxOutputTokens, temperature: 0.4 }
            }),
            signal: controller.signal
          });
          clearTimeout(timeout);
          const gemJson: any = await gemRes.json().catch(() => ({}));
          if (!gemRes.ok) {
            providerError = `PROVIDER_HTTP_${gemRes.status}`;
          } else {
            providerText = String(gemJson?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? '').join('') ?? '').trim();
            const usage = gemJson?.usageMetadata;
            const promptTokens = Number(usage?.promptTokenCount ?? 0) || 0;
            const candTokens = Number(usage?.candidatesTokenCount ?? 0) || 0;
            const total = Number(usage?.totalTokenCount ?? (promptTokens + candTokens)) || 0;
            // Use provider-reported total when available; fallback to estimate (bounded by reservation on settle).
            actualTokens = total > 0 ? total : estimatedTokens;
            if (!providerText) providerError = 'EMPTY_PROVIDER_RESPONSE';
          }
        } catch (e: any) {
          providerError = e?.name === 'AbortError' ? 'PROVIDER_TIMEOUT' : (String(e?.message || 'PROVIDER_ERROR').slice(0, 60));
        }

        const refunded = Boolean(providerError);
        const settleRes = await stub.fetch('https://quota/settle', { method: 'POST', body: JSON.stringify({ uid: user.uid, requestId, reservedTokens: reserve.reservedTokens, actualTokens: refunded ? 0 : actualTokens, refunded, now: Date.now(), config: cfg }) });
        const settleData = await settleRes.json().catch(() => ({}));
        const chargedTokens = Number((settleData as any)?.chargedTokens ?? (refunded ? 0 : actualTokens));

        if (providerError) {
          const status = providerError === 'PROVIDER_NOT_CONFIGURED' ? 503 : 502;
          return json({ error: providerError, message: 'AI service is temporarily unavailable.', refunded: true, requestId }, status, cors);
        }
        return json({ text: providerText, provider: 'GEMINI', model: (env.DEFAULT_GEMINI_MODEL || 'gemini-2.5-flash').trim(), usage: { estimatedTokens, actualTokens, chargedTokens }, quota: { remainingAfterReserve: reserve.remainingAfterReserve, effectiveLimit: reserve.effectiveLimit }, requestId }, 200, cors);
      }

      if (url.pathname === '/v1/ai/quota' && req.method === 'GET') {
        const user = await requireAuth(req, env);
        const cfg = await getEffectiveConfig(env);
        const stub = getQuotaStub(env);
        const res = await stub.fetch(`https://quota/status?uid=${encodeURIComponent(user.uid)}&now=${Date.now()}&config=${encodeURIComponent(JSON.stringify(cfg))}`);
        const data = await res.json();
        return json(data, res.status, cors);
      }

      if (url.pathname === '/v1/admin/config' && (req.method === 'GET' || req.method === 'POST')) {
        const user = await requireAuth(req, env);
        if (!user.owner) return json({ error: 'FORBIDDEN' }, 403, cors);
        const stub = getQuotaStub(env);
        if (req.method === 'GET') {
          const res = await stub.fetch('https://quota/admin/config');
          return json(await res.json(), res.status, cors);
        }
        const body = await readJson<any>(req);
        const merged = normalizeConfig({ ...parseConfig(env), ...(body || {}) });
        const res = await stub.fetch('https://quota/admin/config', { method: 'POST', body: JSON.stringify({ config: merged, actorUid: user.uid, now: Date.now() }) });
        return json(await res.json(), res.status, cors);
      }

      if (url.pathname === '/v1/admin/metrics' && req.method === 'GET') {
        const user = await requireAuth(req, env);
        if (!user.owner) return json({ error: 'FORBIDDEN' }, 403, cors);
        const cfg = await getEffectiveConfig(env);
        const stub = getQuotaStub(env);
        const res = await stub.fetch(`https://quota/admin/metrics?now=${Date.now()}&config=${encodeURIComponent(JSON.stringify(cfg))}`);
        const data: any = await res.json();
        return json({
          ...data,
          provider: {
            name: 'GEMINI',
            model: (env.DEFAULT_GEMINI_MODEL || 'gemini-2.5-flash').trim(),
            configured: Boolean((env.GEMINI_API_KEY || '').trim()),
            note: 'Token quotas are server-enforced estimates; actual provider billing depends on provider pricing/usage reporting.'
          }
        }, res.status, cors);
      }

      return json({ error: 'NOT_FOUND' }, 404, cors);
    } catch (e: any) {
      const msg = String(e?.message || 'ERROR');
      const status = msg === 'AUTH_REQUIRED' ? 401
        : msg === 'INVALID_TOKEN' || msg === 'TOKEN_EXPIRED' ? 401
        : msg === 'SERVER_MISCONFIGURED' || msg === 'AUTH_VERIFY_UNAVAILABLE' ? 503
        : msg === 'REQUEST_TOO_LARGE' ? 413
        : 400;
      return json({ error: msg }, status, cors);
    }
  }
};

export class QuotaDurableObject {
  private state: DurableObjectState;
  constructor(state: DurableObjectState) { this.state = state; }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const now = Date.now();
    if (url.pathname === '/reserve' && req.method === 'POST') {
      const body = await req.json() as any;
      const cfg = normalizeConfig(body.config || {});
      const uid = String(body.uid || '');
      const requestId = String(body.requestId || '').trim().slice(0, 120);
      const estimatedTokens = toInt(body.estimatedTokens, 0, 1, 1_000_000);
      const ts = toInt(body.now, now);
      return await this.state.blockConcurrencyWhile(async () => {
        if (requestId) {
          const existing = await this.state.storage.get<any>(`req:${requestId}`);
          if (existing?.status === 'reserved') {
            if (existing.uid && existing.uid !== uid) return json({ error: 'REQUEST_UID_MISMATCH' }, 400);
            return json({ ...existing.decision, requestId, replay: true }, 200);
          }
          if (existing?.status === 'settled') {
            if (existing.uid && existing.uid !== uid) return json({ error: 'REQUEST_UID_MISMATCH' }, 400);
            return json({ allowed: false, reason: 'DUPLICATE_REQUEST', reservedTokens: 0, effectiveLimit: 0, remainingAfterReserve: 0, requestId, replay: true }, 200);
          }
        }
        const userKey = `user:${uid}`;
        let user = (await this.state.storage.get<UsageCounters>(userKey)) ?? freshCounters(ts);
        let global = (await this.state.storage.get<GlobalUsage>('global')) ?? freshGlobal(ts);

        // Safety valve: release stale reserved budget when a prior request never settled (crash/timeout).
        if (user.reserved > 0) {
          const activeReqId = user.activeRequestId;
          if (activeReqId) {
            const active = await this.state.storage.get<any>(`req:${activeReqId}`);
            const age = ts - Number(user.activeRequestAt || user.lastRequestAt || ts);
            if (active?.status === 'reserved' && age > 120_000) {
              const settled = settleReservation({ user, global, uid, now: ts, reservedTokens: Number(active.reservedTokens ?? user.reserved), actualTokens: 0, refunded: true });
              user = { ...settled.user, activeRequestId: undefined, activeRequestAt: undefined };
              global = settled.global;
              await this.state.storage.put(`req:${activeReqId}`, { ...active, status: 'settled', settledAt: ts, refunded: true, chargedTokens: 0, stale: true });
              await this.appendEvent({ type: 'stale_refund', uid, ts, reservedTokens: Number(active.reservedTokens ?? 0), requestId: activeReqId });
            }
          } else {
            const age = ts - Number(user.lastRequestAt || ts);
            if (age > 120_000) {
              const released = user.reserved;
              global = rolloverGlobal(global, ts);
              global.monthReserved = Math.max(0, global.monthReserved - released);
              user = { ...rolloverCounters(user, ts), reserved: 0, inFlight: 0 };
              await this.appendEvent({ type: 'stale_refund', uid, ts, reservedTokens: released });
            }
          }
        }

        const decision = decideReservation({ cfg, user, global, uid, now: ts, estimatedTokens });
        if (!decision.allowed) {
          const g = pruneActiveUsers(rolloverGlobal(global, ts), ts, cfg.allocationPeriodDays);
          g.activeUsers[uid] = ts;
          await this.state.storage.put('global', g);
          await this.state.storage.put(userKey, rolloverCounters(user, ts));
          await this.appendEvent({ type: 'deny', uid, ts, reason: decision.reason, estimatedTokens, requestId });
          return json({ ...decision, requestId }, 200);
        }
        const applied = applyReservation(user, global, uid, ts, decision.reservedTokens);
        const userWithReq: UsageCounters = { ...applied.user, activeRequestId: requestId || undefined, activeRequestAt: requestId ? ts : undefined };
        const globalPruned = pruneActiveUsers(applied.global, ts, cfg.allocationPeriodDays);
        await this.state.storage.put(userKey, userWithReq);
        await this.state.storage.put('global', globalPruned);
        if (requestId) {
          await this.state.storage.put(`req:${requestId}`, { status: 'reserved', uid, reservedTokens: decision.reservedTokens, createdAt: ts, decision });
        }
        await this.appendEvent({ type: 'reserve', uid, ts, reservedTokens: decision.reservedTokens, requestId });
        return json({ ...decision, requestId }, 200);
      });
    }

    if (url.pathname === '/settle' && req.method === 'POST') {
      const body = await req.json() as any;
      const uid = String(body.uid || '');
      const requestId = String(body.requestId || '').trim().slice(0, 120);
      const ts = toInt(body.now, now);
      return await this.state.blockConcurrencyWhile(async () => {
        const reqKey = requestId ? `req:${requestId}` : '';
        if (reqKey) {
          const existing = await this.state.storage.get<any>(reqKey);
          if (existing?.status === 'settled') {
            if (existing.uid && existing.uid !== uid) return json({ error: 'REQUEST_UID_MISMATCH' }, 400);
            return json({ ok: true, chargedTokens: Number(existing.chargedTokens ?? 0), replay: true });
          }
          if (existing?.status === 'reserved') {
            if (existing.uid && existing.uid !== uid) return json({ error: 'REQUEST_UID_MISMATCH' }, 400);
            // use reservedTokens from record for integrity
            body.reservedTokens = Number(existing.reservedTokens ?? body.reservedTokens ?? 0);
          } else if (existing && existing.uid && existing.uid !== uid) {
            return json({ error: 'REQUEST_UID_MISMATCH' }, 400);
          }
        }
        const userKey = `user:${uid}`;
        const user = (await this.state.storage.get<UsageCounters>(userKey)) ?? freshCounters(ts);
        const global = (await this.state.storage.get<GlobalUsage>('global')) ?? freshGlobal(ts);
        const reservedTokens = toInt(body.reservedTokens, 0);
        const settled = settleReservation({ user, global, uid, now: ts, reservedTokens, actualTokens: toInt(body.actualTokens, 0), refunded: Boolean(body.refunded) });
        await this.state.storage.put(userKey, settled.user);
        await this.state.storage.put('global', settled.global);
        if (reqKey) {
          const existing = await this.state.storage.get<any>(reqKey);
          await this.state.storage.put(reqKey, { ...(existing || {}), status: 'settled', uid, reservedTokens, settledAt: ts, chargedTokens: settled.chargedTokens, refunded: Boolean(body.refunded) });
        }
        // clear active request marker if it matches
        if (requestId && settled.user.activeRequestId === requestId) {
          settled.user.activeRequestId = undefined;
          settled.user.activeRequestAt = undefined;
          await this.state.storage.put(userKey, settled.user);
        }
        await this.appendEvent({ type: body.refunded ? 'refund' : 'settle', uid, ts, reservedTokens, chargedTokens: settled.chargedTokens, requestId });
        return json({ ok: true, chargedTokens: settled.chargedTokens });
      });
    }

    if (url.pathname === '/status' && req.method === 'GET') {
      const uid = String(url.searchParams.get('uid') || '');
      const ts = toInt(url.searchParams.get('now'), now);
      const cfg = normalizeConfig(JSON.parse(url.searchParams.get('config') || '{}'));
      const user = rolloverCounters((await this.state.storage.get<UsageCounters>(`user:${uid}`)) ?? freshCounters(ts), ts);
      const global = rolloverGlobal((await this.state.storage.get<GlobalUsage>('global')) ?? freshGlobal(ts), ts);
      const { perUserAllocation, activeCount, globalRemaining } = (await import('./quota.ts')).computeAdaptiveMonthlyAllocation(cfg, global, uid);
      const effectiveMonthly = Math.min(cfg.monthlyLimitTokens, perUserAllocation);
      return json({
        uid,
        activeUsers: activeCount,
        effectiveMonthlyLimit: effectiveMonthly,
        used: { day: user.dayUsed, week: user.weekUsed, month: user.monthUsed },
        reserved: { user: user.reserved, global: global.monthReserved },
        remaining: {
          day: Math.max(0, cfg.dailyLimitTokens - user.dayUsed - user.reserved),
          week: Math.max(0, cfg.weeklyLimitTokens - user.weekUsed - user.reserved),
          month: Math.max(0, effectiveMonthly - user.monthUsed - user.reserved),
          global: globalRemaining
        },
        limits: { daily: cfg.dailyLimitTokens, weekly: cfg.weeklyLimitTokens, monthlyConfigured: cfg.monthlyLimitTokens, globalMonthlyBudget: cfg.globalMonthlyBudgetTokens },
        period: { dayKey: user.dayKey, weekKey: user.weekKey, monthKey: user.monthKey }
      });
    }

    if (url.pathname === '/admin/config' && req.method === 'GET') {
      const config = (await this.state.storage.get<QuotaConfig>('config')) ?? null;
      return json({ config });
    }
    if (url.pathname === '/admin/config' && req.method === 'POST') {
      const body = await req.json() as any;
      const config = normalizeConfig(body.config || {});
      await this.state.storage.put('config', config);
      await this.appendEvent({ type: 'config', uid: String(body.actorUid||''), ts: toInt(body.now, now) });
      return json({ ok: true, config });
    }
    if (url.pathname === '/admin/metrics' && req.method === 'GET') {
      const ts = toInt(url.searchParams.get('now'), now);
      const cfg = normalizeConfig(JSON.parse(url.searchParams.get('config') || '{}'));
      const global = rolloverGlobal((await this.state.storage.get<GlobalUsage>('global')) ?? freshGlobal(ts), ts);
      const events = (await this.state.storage.get<any[]>('events')) ?? [];
      const denials = events.filter(e => e.type === 'deny').length;
      const reserves = events.filter(e => e.type === 'reserve').length;
      const settles = events.filter(e => e.type === 'settle').length;
      const refunds = events.filter(e => e.type === 'refund').length;
      return json({
        monthKey: global.monthKey,
        activeUsers: Object.keys(global.activeUsers).length,
        monthUsedTokens: global.monthUsed,
        monthReservedTokens: global.monthReserved,
        globalRemainingTokens: Math.max(0, cfg.globalMonthlyBudgetTokens - cfg.reservedCapacityTokens - global.monthUsed - global.monthReserved),
        config: cfg,
        counters: { denials, reserves, settles, refunds },
        recentEvents: events.slice(-50).map((e) => ({ ...e, uid: e.uid ? `${String(e.uid).slice(0,6)}…` : undefined }))
      });
    }

    return json({ error: 'NOT_FOUND' }, 404);
  }

  private async appendEvent(event: any) {
    const events = (await this.state.storage.get<any[]>('events')) ?? [];
    events.push(event);
    const bounded = events.length > 500 ? events.slice(events.length - 500) : events;
    await this.state.storage.put('events', bounded);
  }
}
