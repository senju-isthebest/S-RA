import { QuotaDurableObject } from './src/index.ts';
class MemoryStorage { map=new Map(); async get(k){return this.map.get(k);} async put(k,v){this.map.set(k,structuredClone(v));} async delete(k){return this.map.delete(k);} async list(){return new Map(this.map);} }
class MockState { storage=new MemoryStorage(); async blockConcurrencyWhile(fn){return await fn();} }
const obj=new QuotaDurableObject(new MockState());
const cfg={ dailyLimitTokens:10000,weeklyLimitTokens:10000,monthlyLimitTokens:10000,globalMonthlyBudgetTokens:500,reservedCapacityTokens:0,minUserAllocationTokens:0,maxConcurrentPerUser:2,requestsPerMinute:100, allocationPeriodDays:30, maxRequestTokens:20000 };
const now=Date.UTC(2026,0,2);
async function post(path,body){ const res=await obj.fetch(new Request('https://quota'+path,{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'}})); return {status:res.status, body:await res.json()}; }
console.log('r1', await post('/reserve',{uid:'u1',requestId:'b1',estimatedTokens:500,config:cfg,now}));
console.log('r2', await post('/reserve',{uid:'u2',requestId:'b2',estimatedTokens:100,config:cfg,now:now+1}));
const st = await obj.fetch(new Request('https://quota/admin/metrics?now='+(now+2)+'&config='+encodeURIComponent(JSON.stringify(cfg))));
console.log('metrics', await st.json());
