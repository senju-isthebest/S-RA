export type QuotaConfig = {
  dailyLimitTokens: number;
  weeklyLimitTokens: number;
  monthlyLimitTokens: number;
  globalMonthlyBudgetTokens: number;
  reservedCapacityTokens: number;
  minUserAllocationTokens: number;
  maxRequestTokens: number;
  maxConcurrentPerUser: number;
  requestsPerMinute: number;
  allocationPeriodDays: number;
};

export type UsageCounters = {
  dayKey: string;
  weekKey: string;
  monthKey: string;
  dayUsed: number;
  weekUsed: number;
  monthUsed: number;
  reserved: number;
  inFlight: number;
  lastRequestAt: number;
  minuteWindowStart: number;
  minuteCount: number;
  activeRequestId?: string;
  activeRequestAt?: number;
};

export type ReservationRecord = {
  uid: string;
  reservedTokens: number;
  createdAt: number;
  settled: boolean;
  settledAt?: number;
  actualTokens?: number;
  refunded?: boolean;
};

export type GlobalUsage = {
  monthKey: string;
  monthUsed: number;
  monthReserved: number;
  activeUsers: Record<string, number>; // uid -> lastActiveMs
};

export type ReservationDecision = {
  allowed: boolean;
  reason?: 'DAILY_LIMIT' | 'WEEKLY_LIMIT' | 'MONTHLY_LIMIT' | 'GLOBAL_BUDGET' | 'RATE_LIMIT' | 'CONCURRENCY' | 'INVALID';
  reservedTokens: number;
  effectiveLimit: number;
  remainingAfterReserve: number;
  retryAfterMs?: number;
};

export function toInt(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

export function normalizeConfig(input: Partial<QuotaConfig>): QuotaConfig {
  const cfg: QuotaConfig = {
    dailyLimitTokens: toInt(input.dailyLimitTokens, 20000, 100, 10_000_000),
    weeklyLimitTokens: toInt(input.weeklyLimitTokens, 100000, 100, 50_000_000),
    monthlyLimitTokens: toInt(input.monthlyLimitTokens, 300000, 100, 200_000_000),
    globalMonthlyBudgetTokens: toInt(input.globalMonthlyBudgetTokens, 5_000_000, 1000, 2_000_000_000),
    reservedCapacityTokens: toInt(input.reservedCapacityTokens, 250000, 0, 2_000_000_000),
    minUserAllocationTokens: toInt(input.minUserAllocationTokens, 5000, 0, 10_000_000),
    maxRequestTokens: toInt(input.maxRequestTokens, 4000, 256, 128_000),
    maxConcurrentPerUser: toInt(input.maxConcurrentPerUser, 2, 1, 20),
    requestsPerMinute: toInt(input.requestsPerMinute, 20, 1, 500),
    allocationPeriodDays: toInt(input.allocationPeriodDays, 30, 1, 90)
  };
  if (cfg.reservedCapacityTokens > cfg.globalMonthlyBudgetTokens) cfg.reservedCapacityTokens = Math.floor(cfg.globalMonthlyBudgetTokens * 0.2);
  if (cfg.minUserAllocationTokens > cfg.monthlyLimitTokens) cfg.minUserAllocationTokens = cfg.monthlyLimitTokens;
  return cfg;
}

export function utcDayKey(ts: number): string { return new Date(ts).toISOString().slice(0, 10); }
export function utcMonthKey(ts: number): string { return new Date(ts).toISOString().slice(0, 7); }
export function utcWeekKey(ts: number): string {
  const d = new Date(Date.UTC(new Date(ts).getUTCFullYear(), new Date(ts).getUTCMonth(), new Date(ts).getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2,'0')}`;
}

export function freshCounters(ts: number): UsageCounters {
  return { dayKey: utcDayKey(ts), weekKey: utcWeekKey(ts), monthKey: utcMonthKey(ts), dayUsed: 0, weekUsed: 0, monthUsed: 0, reserved: 0, inFlight: 0, lastRequestAt: 0, minuteWindowStart: ts, minuteCount: 0 };
}

export function rolloverCounters(c: UsageCounters, ts: number): UsageCounters {
  const next = { ...c };
  const day = utcDayKey(ts); const week = utcWeekKey(ts); const month = utcMonthKey(ts);
  if (next.dayKey !== day) { next.dayKey = day; next.dayUsed = 0; }
  if (next.weekKey !== week) { next.weekKey = week; next.weekUsed = 0; }
  if (next.monthKey !== month) {
    // Month boundary: clear month usage counters. Reserved/inFlight are handled by reservation records/cleanup.
    next.monthKey = month; next.monthUsed = 0;
  }
  if (ts - next.minuteWindowStart >= 60_000) { next.minuteWindowStart = ts; next.minuteCount = 0; }
  return next;
}

export function freshGlobal(ts: number): GlobalUsage {
  return { monthKey: utcMonthKey(ts), monthUsed: 0, monthReserved: 0, activeUsers: {} };
}

export function rolloverGlobal(g: GlobalUsage, ts: number): GlobalUsage {
  const month = utcMonthKey(ts);
  if (g.monthKey !== month) return { monthKey: month, monthUsed: 0, monthReserved: 0, activeUsers: {} };
  return { ...g, activeUsers: { ...g.activeUsers } };
}

export function pruneActiveUsers(g: GlobalUsage, ts: number, periodDays: number): GlobalUsage {
  const cutoff = ts - periodDays * 86400000;
  const activeUsers: Record<string, number> = {};
  for (const [uid, last] of Object.entries(g.activeUsers)) {
    if (last >= cutoff) activeUsers[uid] = last;
  }
  return { ...g, activeUsers };
}

export function computeAdaptiveMonthlyAllocation(cfg: QuotaConfig, g: GlobalUsage, uid: string): { activeCount: number; perUserAllocation: number; globalRemaining: number } {
  const activeCount = Math.max(1, Object.keys(g.activeUsers).length || (g.activeUsers[uid] ? 0 : 1));
  const globalRemaining = Math.max(0, cfg.globalMonthlyBudgetTokens - cfg.reservedCapacityTokens - g.monthUsed - g.monthReserved);
  // Fair share of remaining distributable capacity. Never oversubscribe the global remaining budget.
  const fairShare = Math.floor(globalRemaining / activeCount);
  // Only grant min allocation when it can be given to every active user without exceeding remaining budget.
  const minForAll = cfg.minUserAllocationTokens * activeCount;
  const perUserAllocation = Math.min(
    cfg.monthlyLimitTokens,
    Math.max(0, fairShare < cfg.minUserAllocationTokens && globalRemaining >= minForAll ? cfg.minUserAllocationTokens : fairShare)
  );
  return { activeCount, perUserAllocation, globalRemaining };
}

export function estimateReserveTokens(input: { prompt?: string; system?: string; requestedMaxOutputTokens?: number; config: QuotaConfig }): number {
  const text = `${input.prompt ?? ''}\n${input.system ?? ''}`;
  // Rough deterministic estimate (~4 chars/token) + output budget. Server-side cap applies.
  const promptEstimate = Math.ceil(text.length / 4);
  const outputBudget = Math.min(input.config.maxRequestTokens, toInt(input.requestedMaxOutputTokens, Math.min(1024, input.config.maxRequestTokens), 128, input.config.maxRequestTokens));
  return Math.min(input.config.maxRequestTokens * 2, Math.max(256, promptEstimate + outputBudget));
}

export function decideReservation(args: { cfg: QuotaConfig; user: UsageCounters; global: GlobalUsage; uid: string; now: number; estimatedTokens: number }): ReservationDecision {
  const { cfg, now } = args;
  const user = rolloverCounters(args.user, now);
  const global = pruneActiveUsers(rolloverGlobal(args.global, now), now, cfg.allocationPeriodDays);
  // count current user as active for allocation calculation
  if (!global.activeUsers[args.uid]) global.activeUsers[args.uid] = now;
  const { perUserAllocation, globalRemaining } = computeAdaptiveMonthlyAllocation(cfg, global, args.uid);
  const effectiveMonthly = Math.min(cfg.monthlyLimitTokens, perUserAllocation);
  const requested = Math.max(1, Math.min(cfg.maxRequestTokens * 2, Math.floor(args.estimatedTokens)));

  if (user.inFlight >= cfg.maxConcurrentPerUser) return { allowed: false, reason: 'CONCURRENCY', reservedTokens: 0, effectiveLimit: effectiveMonthly, remainingAfterReserve: Math.max(0, effectiveMonthly - user.monthUsed - user.reserved), retryAfterMs: 1000 };
  if (user.minuteCount >= cfg.requestsPerMinute && now - user.minuteWindowStart < 60_000) {
    return { allowed: false, reason: 'RATE_LIMIT', reservedTokens: 0, effectiveLimit: effectiveMonthly, remainingAfterReserve: Math.max(0, effectiveMonthly - user.monthUsed - user.reserved), retryAfterMs: 60_000 - (now - user.minuteWindowStart) };
  }
  const dayRemaining = Math.max(0, cfg.dailyLimitTokens - user.dayUsed - user.reserved);
  const weekRemaining = Math.max(0, cfg.weeklyLimitTokens - user.weekUsed - user.reserved);
  const monthRemaining = Math.max(0, effectiveMonthly - user.monthUsed - user.reserved);
  if (requested > globalRemaining) return { allowed: false, reason: 'GLOBAL_BUDGET', reservedTokens: 0, effectiveLimit: effectiveMonthly, remainingAfterReserve: monthRemaining };
  if (requested > dayRemaining) return { allowed: false, reason: 'DAILY_LIMIT', reservedTokens: 0, effectiveLimit: effectiveMonthly, remainingAfterReserve: monthRemaining };
  if (requested > weekRemaining) return { allowed: false, reason: 'WEEKLY_LIMIT', reservedTokens: 0, effectiveLimit: effectiveMonthly, remainingAfterReserve: monthRemaining };
  if (requested > monthRemaining) return { allowed: false, reason: 'MONTHLY_LIMIT', reservedTokens: 0, effectiveLimit: effectiveMonthly, remainingAfterReserve: monthRemaining };

  return { allowed: true, reservedTokens: requested, effectiveLimit: effectiveMonthly, remainingAfterReserve: Math.max(0, monthRemaining - requested) };
}

export function applyReservation(user: UsageCounters, global: GlobalUsage, uid: string, now: number, reservedTokens: number): { user: UsageCounters; global: GlobalUsage } {
  const u = rolloverCounters(user, now);
  const g = rolloverGlobal(global, now);
  u.reserved += reservedTokens; u.inFlight += 1; u.lastRequestAt = now; u.minuteCount += 1; if (now - u.minuteWindowStart >= 60_000) { u.minuteWindowStart = now; u.minuteCount = 1; }
  g.monthReserved += reservedTokens; g.activeUsers[uid] = now;
  return { user: u, global: g };
}


export function releaseStaleReservation(user: UsageCounters, global: GlobalUsage, now: number, maxAgeMs = 120_000): { user: UsageCounters; global: GlobalUsage; released: number } {
  const u = rolloverCounters(user, now);
  const g = rolloverGlobal(global, now);
  // If there's an in-flight/reserved amount but it's very old, release it as a safety valve.
  // Normal path is explicit settle with requestId.
  const age = now - (u.lastRequestAt || 0);
  if (u.reserved > 0 && age > maxAgeMs) {
    const released = u.reserved;
    u.reserved = 0;
    u.inFlight = 0;
    g.monthReserved = Math.max(0, g.monthReserved - released);
    return { user: u, global: g, released };
  }
  // also clamp negatives/corruption
  if (u.reserved < 0) u.reserved = 0;
  if (u.inFlight < 0) u.inFlight = 0;
  if (g.monthReserved < 0) g.monthReserved = 0;
  return { user: u, global: g, released: 0 };
}
export function settleReservation(args: { user: UsageCounters; global: GlobalUsage; uid: string; now: number; reservedTokens: number; actualTokens: number; refunded?: boolean }): { user: UsageCounters; global: GlobalUsage; chargedTokens: number } {
  const u = rolloverCounters(args.user, args.now);
  const g = rolloverGlobal(args.global, args.now);
  const reserved = Math.max(0, args.reservedTokens);
  // Never charge more than the reserved budget. If provider reports less, charge less.
  const actual = Math.max(0, Math.min(args.actualTokens, reserved > 0 ? reserved : args.actualTokens));
  const charged = args.refunded ? 0 : actual;
  u.reserved = Math.max(0, u.reserved - reserved);
  u.inFlight = Math.max(0, u.inFlight - 1);
  u.dayUsed += charged; u.weekUsed += charged; u.monthUsed += charged;
  g.monthReserved = Math.max(0, g.monthReserved - reserved);
  g.monthUsed += charged;
  g.activeUsers[args.uid] = args.now;
  return { user: u, global: g, chargedTokens: charged };
}
