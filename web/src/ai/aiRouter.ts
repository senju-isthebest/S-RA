import type { AiProviderConfig } from '../types/sora';

export interface AiTurnResult {
  text: string;
  provider: 'OLLAMA' | 'GEMINI' | 'SORA';
  model: string;
  quota?: {
    remainingAfterReserve?: number;
    effectiveLimit?: number;
  };
}

export interface EndpointValidationResult {
  valid: boolean;
  normalized: string;
  isLocal: boolean;
  error?: string;
}

export function redactSecrets(input: string, extraSecrets: string[] = []): string {
  let out = input
    .replace(/AIza[0-9A-Za-z\-_]{16,}/g, '[REDACTED_API_KEY]')
    .replace(/([?&](?:key|api_key|apikey|token|access_token)=)[^&\s]+/gi, '$1[REDACTED]')
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key\s*[:=]\s*)\S+/gi, '$1[REDACTED]');
  for (const s of extraSecrets) {
    const clean = s.trim();
    if (clean.length >= 6) {
      out = out.split(clean).join('[REDACTED]');
    }
  }
  return out;
}

function parseIpv4(host: string): number[] | null {
  const parts = host.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return null;
  return nums;
}

function extractMappedIpv4(ipv6Lower: string): string | null {
  if (ipv6Lower.startsWith('::ffff:')) {
    const mapped = ipv6Lower.slice('::ffff:'.length);
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(mapped)) return mapped;
    const parts = mapped.split(':').filter(Boolean);
    if (parts.length === 2 && parts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
      const hi = parseInt(parts[0], 16);
      const lo = parseInt(parts[1], 16);
      return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
    }
  }
  return null;
}

function isDisallowedHost(hostRaw: string): boolean {
  const host = hostRaw.toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
  if (host === '0.0.0.0' || host === '::' || host === 'metadata.google.internal') return true;
  const mappedIpv4 = extractMappedIpv4(host);
  if (mappedIpv4) return isDisallowedHost(mappedIpv4);
  const ipv4 = parseIpv4(host);
  if (ipv4) {
    const [a,b] = ipv4;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true; // link-local metadata
  }
  // IPv6 ULA fc00::/7 and link-local fe80::/10
  if (/^(fc|fd)[0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host) || host.startsWith('fe80:')) return true;
  return false;
}

function isLocalHost(hostRaw: string): boolean {
  const host = hostRaw.toLowerCase().replace(/^\[/, '').replace(/\]$/, '');
  if (host === 'localhost' || host === '::1' || host.endsWith('.local')) return true;

  const mappedIpv4 = extractMappedIpv4(host);
  if (mappedIpv4) return isLocalHost(mappedIpv4);

  const ipv4 = parseIpv4(host);
  if (!ipv4) return false;
  const [a, b] = ipv4;
  if (a === 10 || a === 127) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  return false;
}

export function validateOllamaEndpoint(raw: string): EndpointValidationResult {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return {
      valid: false,
      normalized: '',
      isLocal: false,
      error: 'Ollama endpoint is empty.'
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return {
      valid: false,
      normalized: '',
      isLocal: false,
      error: 'Ollama endpoint must be a valid URL (example: http://127.0.0.1:11434).'
    };
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    return { valid: false, normalized: '', isLocal: false, error: 'Ollama endpoint must use http or https.' };
  }
  if (url.username || url.password) {
    return { valid: false, normalized: '', isLocal: false, error: 'Ollama endpoint must not include credentials in the URL.' };
  }

  const isLocal = isLocalHost(url.hostname);
  if (isDisallowedHost(url.hostname)) {
    return { valid: false, normalized: '', isLocal, error: 'Ollama endpoint host is not allowed for security reasons.' };
  }
  if (url.protocol === 'http:' && !isLocal) {
    return {
      valid: false,
      normalized: '',
      isLocal,
      error: 'Cleartext HTTP is restricted to local/private hosts; use HTTPS for remote Ollama endpoints.'
    };
  }

  const normalized = `${url.origin}${url.pathname}`.replace(/\/+$/, '');
  return { valid: true, normalized, isLocal };
}

export async function testOllamaConnection(
  config: AiProviderConfig,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; models: string[]; message: string }> {
  const check = validateOllamaEndpoint(config.ollamaEndpoint);
  if (!check.valid) return { ok: false, models: [], message: check.error ?? 'Invalid Ollama endpoint' };
  try {
    const res = await fetchImpl(`${check.normalized}/api/tags`, {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return { ok: false, models: [], message: `Ollama HTTP ${res.status}` };
    const json = (await res.json()) as { models?: Array<{ name?: string; model?: string }> };
    const models = (json.models ?? [])
      .map((m) => m.name ?? m.model ?? '')
      .filter((v): v is string => Boolean(v));
    return { ok: true, models, message: `Connected (${models.length} models)` };
  } catch (err) {
    return {
      ok: false,
      models: [],
      message: redactSecrets(err instanceof Error ? err.message : 'Ollama unreachable')
    };
  }
}

export async function testGeminiConnection(
  modelName: string,
  geminiApiKey: string,
  timeoutMs: number,
  localOnlyPrivacyMode: boolean,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; message: string }> {
  if (localOnlyPrivacyMode) {
    return { ok: false, message: 'Local-Only Privacy Mode is enabled. Gemini is blocked by policy.' };
  }
  const key = geminiApiKey.trim();
  if (!key) return { ok: false, message: 'Gemini API key is required.' };
  const model = modelName.trim() || 'gemini-3-flash-preview';
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetchImpl(url, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: OK' }] }]
      }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!res.ok) {
      return { ok: false, message: `Gemini HTTP ${res.status}` };
    }
    return { ok: true, message: `Gemini connected (${model})` };
  } catch (err) {
    return { ok: false, message: redactSecrets(err instanceof Error ? err.message : 'Gemini unreachable', [key]) };
  }
}

export interface GatewayQuotaStatus {
  activeUsers?: number;
  effectiveMonthlyLimit?: number;
  used?: { day: number; week: number; month: number };
  remaining?: { day: number; week: number; month: number; global: number };
  limits?: { daily: number; weekly: number; monthlyConfigured: number; globalMonthlyBudget: number };
  period?: { dayKey: string; weekKey: string; monthKey: string };
}

export async function fetchGatewayQuota(baseUrl: string, firebaseIdToken: string, fetchImpl: typeof fetch = fetch): Promise<GatewayQuotaStatus> {
  const res = await fetchImpl(`${baseUrl.replace(/\/+$/,'')}/v1/ai/quota`, {
    headers: { Authorization: `Bearer ${firebaseIdToken}` },
    signal: AbortSignal.timeout(8000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.error || `Quota HTTP ${res.status}`);
  return data as GatewayQuotaStatus;
}

async function callGatewayGenerate(args: {
  baseUrl: string;
  firebaseIdToken: string;
  prompt: string;
  systemPrompt: string;
  signal?: AbortSignal;
  fetchImpl: typeof fetch;
}): Promise<AiTurnResult> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  args.signal?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const res = await args.fetchImpl(`${args.baseUrl.replace(/\/+$/,'')}/v1/ai/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${args.firebaseIdToken}`
      },
      body: JSON.stringify({ prompt: args.prompt, system: args.systemPrompt, maxOutputTokens: 1024 }),
      signal: controller.signal
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = String(data?.error || `HTTP_${res.status}`);
      const retry = data?.retryAfterMs ? ` Try again in ${Math.ceil(Number(data.retryAfterMs)/1000)}s.` : '';
      const remaining = typeof data?.remainingAfterReserve === 'number' ? ` Remaining: ${data.remainingAfterReserve} tokens.` : '';
      const msgMap: Record<string, string> = {
        DAILY_LIMIT: `Daily AI limit reached.${remaining}${retry}`,
        WEEKLY_LIMIT: `Weekly AI limit reached.${remaining}${retry}`,
        MONTHLY_LIMIT: `Monthly AI allocation reached.${remaining}${retry}`,
        GLOBAL_BUDGET: `SORA AI capacity is temporarily full. Please try later.${retry}`,
        RATE_LIMIT: `Too many requests. Please slow down.${retry}`,
        CONCURRENCY: `Another AI request is still running. Please wait.${retry}`,
        PROVIDER_NOT_CONFIGURED: 'SORA AI is not configured on the server yet.',
        PROVIDER_TIMEOUT: 'The AI service timed out. Please try again.',
      };
      throw new Error(msgMap[code] || data?.message || `SORA AI unavailable (${code}).`);
    }
    const text = String(data?.text || '').trim();
    if (!text) throw new Error('Empty AI response');
    return { text, provider: 'SORA', model: String(data?.model || 'managed'), quota: data?.quota };
  } finally {
    clearTimeout(timer);
    args.signal?.removeEventListener('abort', onAbort);
  }
}

export async function generateWithRouter(
  prompt: string,
  systemPrompt: string,
  config: AiProviderConfig,
  fetchImpl: typeof fetch = fetch,
  options?: { localOnlyPrivacyMode?: boolean; runtimeGeminiApiKey?: string; signal?: AbortSignal; gatewayBaseUrl?: string; firebaseIdToken?: string }
): Promise<AiTurnResult> {
  if (options?.signal?.aborted) {
    throw new DOMException('AI request cancelled by user.', 'AbortError');
  }
  const privacyMode = Boolean(options?.localOnlyPrivacyMode);
  const resolvedGeminiKey = (options?.runtimeGeminiApiKey ?? config.geminiApiKey ?? '').trim();
  const gatewayBaseUrl = (options?.gatewayBaseUrl || '').trim();
  const firebaseIdToken = (options?.firebaseIdToken || '').trim();
  const gatewayAvailable = Boolean(gatewayBaseUrl && firebaseIdToken);

  const rawOrder: Array<'OLLAMA' | 'GEMINI' | 'SORA'> = (() => {
    switch (config.strategy) {
      case 'OLLAMA_ONLY':
        return ['OLLAMA'];
      case 'GEMINI_ONLY':
        return gatewayAvailable ? ['SORA'] : ['GEMINI'];
      case 'GEMINI_FIRST':
        return config.fallbackEnabled
          ? (gatewayAvailable ? ['SORA', 'OLLAMA'] : ['GEMINI', 'OLLAMA'])
          : (gatewayAvailable ? ['SORA'] : ['GEMINI']);
      case 'OLLAMA_FIRST':
        return config.fallbackEnabled
          ? (gatewayAvailable ? ['OLLAMA', 'SORA'] : ['OLLAMA', 'GEMINI'])
          : ['OLLAMA'];
      case 'AUTO':
      default:
        // Default product experience: managed SORA AI first for signed-in users.
        if (gatewayAvailable) return config.fallbackEnabled ? ['SORA', 'OLLAMA'] : ['SORA'];
        return config.fallbackEnabled ? ['OLLAMA', 'GEMINI'] : ['OLLAMA'];
    }
  })();

  const order = privacyMode ? rawOrder.filter((p) => p === 'OLLAMA') : rawOrder;
  if (order.length === 0) {
    throw new Error('Local-Only Privacy Mode blocks cloud AI requests. Select Ollama or disable Local-Only mode.');
  }

  let lastErr = 'No configured AI provider succeeded';
  for (const provider of order) {
    if (options?.signal?.aborted) throw new DOMException('AI request cancelled by user.', 'AbortError');
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      if (provider === 'SORA') {
        return await callGatewayGenerate({ baseUrl: gatewayBaseUrl, firebaseIdToken, prompt, systemPrompt, signal: options?.signal, fetchImpl });
      }
      if (provider === 'OLLAMA') {
        const check = validateOllamaEndpoint(config.ollamaEndpoint);
        if (!check.valid) throw new Error(check.error);
        if (privacyMode && !check.isLocal) {
          throw new Error('Local-Only Privacy Mode requires a local/private Ollama endpoint.');
        }
        const res = await fetchImpl(`${check.normalized}/api/chat`, {
          method: 'POST',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: config.ollamaModel || 'llama3.2:3b',
            stream: false,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: prompt }
            ]
          })
        });
        if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
        const json = (await res.json()) as { message?: { content?: string } };
        const text = json.message?.content?.trim() ?? '';
        if (!text) throw new Error('Empty Ollama response');
        return { text, provider: 'OLLAMA', model: config.ollamaModel };
      } else {
        if (!resolvedGeminiKey) throw new Error(gatewayAvailable ? 'SORA AI unavailable and no local fallback configured.' : 'Gemini API key not configured');
        const model = config.geminiModel || 'gemini-3-flash-preview';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
        const res = await fetchImpl(url, {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': resolvedGeminiKey
          },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }]
          })
        });
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const json = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? '';
        if (!text) throw new Error('Empty Gemini response');
        return { text, provider: 'GEMINI', model };
      }
    } catch (err) {
      if (options?.signal?.aborted) {
        throw new DOMException('AI request cancelled by user.', 'AbortError');
      }
      lastErr = redactSecrets(err instanceof Error ? err.message : 'Provider call failed', [resolvedGeminiKey, firebaseIdToken]);
    } finally {
      clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
  throw new Error(lastErr);
}
