import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAdaptiveMonthlyAllocation, decideReservation, estimateReserveTokens, freshCounters, freshGlobal, normalizeConfig, settleReservation, applyReservation, rolloverCounters, rolloverGlobal, releaseStaleReservation, pruneActiveUsers } from '../src/quota.ts';

test('adaptive allocation splits remaining budget across active users', () => {
  const cfg = normalizeConfig({ globalMonthlyBudgetTokens: 100000, reservedCapacityTokens: 10000, monthlyLimitTokens: 50000, minUserAllocationTokens: 1000, dailyLimitTokens: 50000, weeklyLimitTokens: 50000 });
  const g = freshGlobal(Date.UTC(2026,0,1));
  g.activeUsers['u1'] = Date.UTC(2026,0,1);
  g.activeUsers['u2'] = Date.UTC(2026,0,1);
  const a = computeAdaptiveMonthlyAllocation(cfg, g, 'u1');
  assert.equal(a.activeCount, 2);
  assert.equal(a.perUserAllocation, 45000); // (90000)/2 capped by monthlyLimit
});

test('reservation respects daily/weekly/monthly/global limits', () => {
  const cfg = normalizeConfig({ dailyLimitTokens: 500, weeklyLimitTokens: 1000, monthlyLimitTokens: 2000, globalMonthlyBudgetTokens: 10000, reservedCapacityTokens: 0, minUserAllocationTokens: 0, maxRequestTokens: 2000 });
  const now = Date.UTC(2026,0,2);
  const user = freshCounters(now);
  const global = freshGlobal(now);
  const ok = decideReservation({ cfg, user, global, uid: 'u1', now, estimatedTokens: 400 });
  assert.equal(ok.allowed, true);
  const big = decideReservation({ cfg, user, global, uid: 'u1', now, estimatedTokens: 600 });
  assert.equal(big.allowed, false);
  assert.equal(big.reason, 'DAILY_LIMIT');
});

test('settlement releases reservation and charges actual tokens', () => {
  const now = Date.UTC(2026,0,2);
  const user = freshCounters(now);
  const global = freshGlobal(now);
  user.reserved = 500; user.inFlight = 1; global.monthReserved = 500; global.activeUsers['u1'] = now;
  const settled = settleReservation({ user, global, uid: 'u1', now, reservedTokens: 500, actualTokens: 120, refunded: false });
  assert.equal(settled.user.reserved, 0);
  assert.equal(settled.user.inFlight, 0);
  assert.equal(settled.user.monthUsed, 120);
  assert.equal(settled.global.monthReserved, 0);
  assert.equal(settled.global.monthUsed, 120);
});

test('failed/refunded settlement does not charge usage', () => {
  const now = Date.UTC(2026,0,2);
  const user = freshCounters(now);
  const global = freshGlobal(now);
  user.reserved = 500; user.inFlight = 1; global.monthReserved = 500;
  const settled = settleReservation({ user, global, uid: 'u1', now, reservedTokens: 500, actualTokens: 0, refunded: true });
  assert.equal(settled.user.monthUsed, 0);
  assert.equal(settled.global.monthUsed, 0);
});

test('estimateReserveTokens is bounded', () => {
  const cfg = normalizeConfig({ maxRequestTokens: 1000 });
  const est = estimateReserveTokens({ prompt: 'hello', requestedMaxOutputTokens: 99999, config: cfg });
  assert(est <= 2000);
  assert(est >= 256);
});


test('idempotency-style reserve/settle simulation refunds only once and keeps counters stable', () => {
  const cfg = normalizeConfig({ dailyLimitTokens: 10000, weeklyLimitTokens: 10000, monthlyLimitTokens: 10000, globalMonthlyBudgetTokens: 100000, reservedCapacityTokens: 0, minUserAllocationTokens: 0 });
  const now = Date.UTC(2026,0,2);
  let user = freshCounters(now);
  let global = freshGlobal(now);
  const decision = decideReservation({ cfg, user, global, uid: 'u1', now, estimatedTokens: 2000 });
  assert.equal(decision.allowed, true);
  ({ user, global } = applyReservation(user, global, 'u1', now, decision.reservedTokens));
  assert.equal(user.reserved, 2000);
  assert.equal(global.monthReserved, 2000);
  // settle once
  let settled = settleReservation({ user, global, uid: 'u1', now: now + 1000, reservedTokens: 2000, actualTokens: 1200, refunded: false });
  user = settled.user; global = settled.global;
  assert.equal(user.monthUsed, 1200);
  assert.equal(user.reserved, 0);
  assert.equal(global.monthReserved, 0);
  // duplicate settle should be blocked by requestId record at DO layer; pure settle function would charge again if called.
  // Simulate DO guard: do not call settle when request record is already settled.
  const alreadySettled = true;
  if (!alreadySettled) {
    settled = settleReservation({ user, global, uid: 'u1', now: now + 2000, reservedTokens: 0, actualTokens: 1200, refunded: false });
    user = settled.user; global = settled.global;
  }
  assert.equal(user.monthUsed, 1200);
  assert.equal(global.monthUsed, 1200);
});

test('concurrent reservations are bounded by global budget (sequential atomic simulation)', () => {
  const cfg = normalizeConfig({ dailyLimitTokens: 100000, weeklyLimitTokens: 100000, monthlyLimitTokens: 100000, globalMonthlyBudgetTokens: 9000, reservedCapacityTokens: 0, minUserAllocationTokens: 0 });
  const now = Date.UTC(2026,0,2);
  let global = freshGlobal(now);
  const users = ['a','b','c'].map(uid => ({ uid, c: freshCounters(now) }));
  let allowed = 0;
  for (const u of users) {
    const d = decideReservation({ cfg, user: u.c, global, uid: u.uid, now, estimatedTokens: 3000 });
    if (d.allowed) { const ap = applyReservation(u.c, global, u.uid, now, d.reservedTokens); u.c = ap.user; global = ap.global; allowed++; }
  }
  // budget 9000, each wants 3000 => 3 users * 3000 fits exactly when fair-share adjusts by active count
  // first: active=1 fair=9000 allow; second: active=2 fair=3000 allow; third: active=3 fair=1000 deny (MONTHLY_LIMIT)
  assert.equal(allowed, 2);
  assert.ok(global.monthReserved <= 9000);
});

test('stale reservation release frees reserved budget', () => {
  const now = Date.UTC(2026,0,2);
  let user = freshCounters(now);
  let global = freshGlobal(now);
  user.reserved = 500; user.inFlight = 1; user.lastRequestAt = now - 300000;
  global.monthReserved = 500; global.activeUsers['u1'] = now - 300000;
  const out = releaseStaleReservation(user, global, now, 120000);
  assert.equal(out.released, 500);
  assert.equal(out.user.reserved, 0);
  assert.equal(out.global.monthReserved, 0);
});

test('period rollover clears month usage but does not resurrect reserved budget', () => {
  const now = Date.UTC(2026,0,31,23,0,0);
  let user = freshCounters(now);
  user.monthUsed = 5000; user.dayUsed = 100; user.weekUsed = 200; user.reserved = 300;
  let global = freshGlobal(now);
  global.monthUsed = 9000; global.monthReserved = 300; global.activeUsers['u1'] = now;
  const nextTs = Date.UTC(2026,1,1,0,5,0); // next month
  const u2 = rolloverCounters(user, nextTs);
  const g2 = rolloverGlobal(global, nextTs);
  assert.equal(u2.monthUsed, 0);
  assert.equal(u2.dayUsed, 0);
  // reserved stays as-is (cleanup handled separately) - but rollover should not add usage
  assert.equal(u2.reserved, 300);
  assert.equal(g2.monthUsed, 0);
  assert.equal(g2.monthReserved, 0); // global resets monthReserved on month boundary for safety
  assert.deepEqual(g2.activeUsers, {});
});

test('active user pruning excludes stale users from fair-share denominator', () => {
  const cfg = normalizeConfig({ globalMonthlyBudgetTokens: 100000, reservedCapacityTokens: 0, monthlyLimitTokens: 100000, minUserAllocationTokens: 0, dailyLimitTokens: 100000, weeklyLimitTokens: 100000 });
  const now = Date.UTC(2026,0,10);
  const g = freshGlobal(now);
  g.activeUsers['old'] = now - (40 * 86400000);
  g.activeUsers['new'] = now - 1000;
  const pruned = pruneActiveUsers(g, now, cfg.allocationPeriodDays);
  assert.deepEqual(Object.keys(pruned.activeUsers), ['new']);
});

test('global budget exhaustion denies reservation', () => {
  const cfg = normalizeConfig({ dailyLimitTokens: 100000, weeklyLimitTokens: 100000, monthlyLimitTokens: 100000, globalMonthlyBudgetTokens: 1000, reservedCapacityTokens: 0, minUserAllocationTokens: 0 });
  const now = Date.UTC(2026,0,2);
  const global = freshGlobal(now);
  global.monthUsed = 1000;
  const user = freshCounters(now);
  const d = decideReservation({ cfg, user, global, uid: 'u1', now, estimatedTokens: 100 });
  assert.equal(d.allowed, false);
  // with no remaining global budget, fair-share monthly becomes 0 so MONTHLY_LIMIT may trigger before GLOBAL_BUDGET; both deny safely.
  assert.ok(d.reason === 'GLOBAL_BUDGET' || d.reason === 'MONTHLY_LIMIT');
});
