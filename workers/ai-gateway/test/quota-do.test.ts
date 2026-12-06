import test from 'node:test';
import assert from 'node:assert/strict';
import { QuotaDurableObject } from '../src/index.ts';
import { normalizeConfig } from '../src/quota.ts';

class MemoryStorage {
  map = new Map<string, any>();
  async get<T>(key: string): Promise<T | undefined> { return this.map.get(key) as T | undefined; }
  async put(key: string, value: any): Promise<void> { this.map.set(key, structuredClone(value)); }
  async delete(key: string): Promise<boolean> { return this.map.delete(key); }
  async list(): Promise<Map<string, unknown>> { return new Map(this.map); }
}

class MockState {
  storage = new MemoryStorage();
  async blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T> { return await fn(); }
}

function makeDO() {
  const state = new MockState();
  const obj = new QuotaDurableObject(state as any);
  return { obj, state };
}

async function post(obj: QuotaDurableObject, path: string, body: any) {
  const res = await obj.fetch(new Request(`https://quota${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }));
  return { status: res.status, body: await res.json() as any };
}
async function get(obj: QuotaDurableObject, path: string) {
  const res = await obj.fetch(new Request(`https://quota${path}`, { method: 'GET' }));
  return { status: res.status, body: await res.json() as any };
}

const cfg = { ...normalizeConfig({}), dailyLimitTokens: 10000, weeklyLimitTokens: 10000, monthlyLimitTokens: 10000, globalMonthlyBudgetTokens: 100000, reservedCapacityTokens: 0, minUserAllocationTokens: 0, maxConcurrentPerUser: 2, requestsPerMinute: 100 };

test('DO duplicate reserve with same requestId is idempotent (no double reservation)', async () => {
  const { obj, state } = makeDO();
  const now = Date.UTC(2026,0,2);
  const r1 = await post(obj, '/reserve', { uid: 'u1', requestId: 'req-1', estimatedTokens: 1000, config: cfg, now });
  assert.equal(r1.body.allowed, true);
  assert.equal(r1.body.reservedTokens, 1000);
  const r2 = await post(obj, '/reserve', { uid: 'u1', requestId: 'req-1', estimatedTokens: 1000, config: cfg, now: now + 1 });
  assert.equal(r2.body.allowed, true);
  assert.equal(r2.body.replay, true);
  const storedUser = await state.storage.get<any>('user:u1');
  assert.equal(storedUser.reserved, 1000); // not doubled
  const storedGlobal = await state.storage.get<any>('global');
  assert.equal(storedGlobal.monthReserved, 1000);
});

test('DO duplicate settle with same requestId is idempotent (no double charge/refund)', async () => {
  const { obj, state } = makeDO();
  const now = Date.UTC(2026,0,2);
  await post(obj, '/reserve', { uid: 'u1', requestId: 'req-2', estimatedTokens: 1000, config: cfg, now });
  const s1 = await post(obj, '/settle', { uid: 'u1', requestId: 'req-2', reservedTokens: 1000, actualTokens: 600, refunded: false, config: cfg, now: now + 10 });
  assert.equal(s1.body.ok, true);
  assert.equal(s1.body.chargedTokens, 600);
  const s2 = await post(obj, '/settle', { uid: 'u1', requestId: 'req-2', reservedTokens: 1000, actualTokens: 600, refunded: false, config: cfg, now: now + 20 });
  assert.equal(s2.body.ok, true);
  assert.equal(s2.body.replay, true);
  assert.equal(s2.body.chargedTokens, 600);
  const storedUser = await state.storage.get<any>('user:u1');
  assert.equal(storedUser.monthUsed, 600); // not doubled
  assert.equal(storedUser.reserved, 0);
});

test('DO requestId reuse across different UIDs is rejected', async () => {
  const { obj } = makeDO();
  const now = Date.UTC(2026,0,2);
  const r1 = await post(obj, '/reserve', { uid: 'u1', requestId: 'req-x', estimatedTokens: 500, config: cfg, now });
  assert.equal(r1.body.allowed, true);
  const r2 = await post(obj, '/reserve', { uid: 'u2', requestId: 'req-x', estimatedTokens: 500, config: cfg, now: now + 1 });
  assert.equal(r2.status, 400);
  assert.equal(r2.body.error, 'REQUEST_UID_MISMATCH');

  // settle by wrong UID also rejected
  const sBad = await post(obj, '/settle', { uid: 'u2', requestId: 'req-x', reservedTokens: 500, actualTokens: 100, refunded: false, config: cfg, now: now + 2 });
  assert.equal(sBad.status, 400);
  assert.equal(sBad.body.error, 'REQUEST_UID_MISMATCH');
});

test('DO concurrent-style sequential reservations are bounded (atomic simulation)', async () => {
  const { obj, state } = makeDO();
  const now = Date.UTC(2026,0,2);
  // Two users can reserve; third is denied because fair-share/global remaining is exhausted.
  const tight = { ...cfg, globalMonthlyBudgetTokens: 1200, monthlyLimitTokens: 10000, dailyLimitTokens: 10000, weeklyLimitTokens: 10000, reservedCapacityTokens: 0, minUserAllocationTokens: 0 };
  const r1 = await post(obj, '/reserve', { uid: 'u1', requestId: 'r1', estimatedTokens: 400, config: tight, now });
  const r2 = await post(obj, '/reserve', { uid: 'u2', requestId: 'r2', estimatedTokens: 400, config: tight, now });
  const r3 = await post(obj, '/reserve', { uid: 'u3', requestId: 'r3', estimatedTokens: 400, config: tight, now });
  assert.equal(r1.body.allowed, true);
  assert.equal(r2.body.allowed, true);
  assert.equal(r3.body.allowed, false);
  assert.ok(['GLOBAL_BUDGET','MONTHLY_LIMIT'].includes(r3.body.reason));
  const global = await state.storage.get<any>('global');
  assert.equal(global.monthReserved, 800);
  assert.ok(global.monthReserved <= 1200);
});

test('DO stale reservation cleanup releases budget on next reserve', async () => {
  const { obj, state } = makeDO();
  const now = Date.UTC(2026,0,2);
  const r1 = await post(obj, '/reserve', { uid: 'u1', requestId: 'stale-1', estimatedTokens: 1000, config: cfg, now });
  assert.equal(r1.body.allowed, true);
  // simulate crash/no settle: advance time beyond stale threshold and make a new request
  const later = now + 130_000;
  const r2 = await post(obj, '/reserve', { uid: 'u1', requestId: 'fresh-2', estimatedTokens: 500, config: cfg, now: later });
  assert.equal(r2.body.allowed, true);
  const user = await state.storage.get<any>('user:u1');
  // stale 1000 released, fresh 500 reserved
  assert.equal(user.reserved, 500);
  const global = await state.storage.get<any>('global');
  assert.equal(global.monthReserved, 500);
  const staleRec = await state.storage.get<any>('req:stale-1');
  assert.equal(staleRec.status, 'settled');
  assert.equal(staleRec.stale, true);
  assert.equal(staleRec.refunded, true);
});

test('DO budget exhaustion denies when global budget fully used', async () => {
  const { obj, state } = makeDO();
  const now = Date.UTC(2026,0,2);
  // Single user takes full budget; next request from same user has no global remaining.
  const tight = { ...cfg, globalMonthlyBudgetTokens: 500, monthlyLimitTokens: 10000, dailyLimitTokens: 10000, weeklyLimitTokens: 10000, reservedCapacityTokens: 0, minUserAllocationTokens: 0, maxConcurrentPerUser: 3 };
  const r1 = await post(obj, '/reserve', { uid: 'u1', requestId: 'b1', estimatedTokens: 500, config: tight, now });
  assert.equal(r1.body.allowed, true);
  await post(obj, '/settle', { uid: 'u1', requestId: 'b1', reservedTokens: 500, actualTokens: 500, refunded: false, config: tight, now: now + 1 });
  const r2 = await post(obj, '/reserve', { uid: 'u1', requestId: 'b2', estimatedTokens: 100, config: tight, now: now + 2 });
  assert.equal(r2.body.allowed, false);
  assert.ok(['GLOBAL_BUDGET','MONTHLY_LIMIT'].includes(r2.body.reason));
  const global = await state.storage.get<any>('global');
  assert.equal(global.monthUsed, 500);
  assert.equal(global.monthReserved, 0);
});

test('DO reserve after settle frees capacity', async () => {
  const { obj } = makeDO();
  const now = Date.UTC(2026,0,2);
  const tight = { ...cfg, globalMonthlyBudgetTokens: 1000, monthlyLimitTokens: 10000, dailyLimitTokens: 10000, weeklyLimitTokens: 10000, reservedCapacityTokens: 0, minUserAllocationTokens: 0, maxConcurrentPerUser: 3 };
  const r1 = await post(obj, '/reserve', { uid: 'u1', requestId: 's1', estimatedTokens: 1000, config: tight, now });
  assert.equal(r1.body.allowed, true);
  const s1 = await post(obj, '/settle', { uid: 'u1', requestId: 's1', reservedTokens: 1000, actualTokens: 200, refunded: false, config: tight, now: now + 1 });
  assert.equal(s1.body.ok, true);
  assert.equal(s1.body.chargedTokens, 200);
  // Global remaining is 800. User used 200 this month. Effective monthly cap follows global remaining (800).
  // Requesting 700 > (800-200)=600 should be denied by monthly cap; 500 should pass.
  const rTooBig = await post(obj, '/reserve', { uid: 'u1', requestId: 's2', estimatedTokens: 700, config: tight, now: now + 2 });
  assert.equal(rTooBig.body.allowed, false);
  const r2 = await post(obj, '/reserve', { uid: 'u1', requestId: 's2b', estimatedTokens: 500, config: tight, now: now + 2 });
  assert.equal(r2.body.allowed, true);
  // now used=200 reserved=500 => remaining 100, so 200 should fail
  const r3 = await post(obj, '/reserve', { uid: 'u1', requestId: 's3', estimatedTokens: 200, config: tight, now: now + 3 });
  assert.equal(r3.body.allowed, false);
});
