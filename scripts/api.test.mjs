import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {openDb} from '../server/db.mjs';
import {app} from '../server/index.mjs';
let store,server,base;
before(async()=>{store=openDb(500000,':memory:');server=app(store);await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}`;});
after(async()=>{if(server)await new Promise(r=>server.close(r));store?.db.close();});
async function read(path,params={}){const res=await fetch(base+path+'?'+new URLSearchParams(params));assert.equal(res.status,200);return res.json();}
test('500,000 records, stable paging, and no overlap',async()=>{const a=await read('/api/shipments'),b=await read('/api/shipments',{page:2}),c=await read('/api/shipments',{page:5000});assert.equal(a.totalCount,500000);assert.equal(a.rows.length,100);assert.equal(b.rows.length,100);assert.equal(c.rows.length,100);assert.equal(new Set([...a.rows,...b.rows,...c.rows].map(r=>r.id)).size,300);});
test('delay filter and server sort',async()=>{const a=await read('/api/shipments',{delayed:1,min:31,sort:'delay:desc',pageSize:50});assert.ok(a.totalCount>50);assert.equal(a.rows.length,50);assert.ok(a.rows.every((r,i)=>r.delayed&&r.shipped===null&&r.due<a.asOf&&r.delay>=31&&(!i||a.rows[i-1].delay>=r.delay)));});
test('Korean text search and combined column conditions',async()=>{const a=await read('/api/shipments',{q:'한울',region:'서울',filters:JSON.stringify([{field:'amount',conditions:[{op:'GE',value:10000000}]}])});assert.ok(a.totalCount>100);assert.ok(a.rows.every(r=>r.customer.includes('한울')&&r.region==='서울'&&r.amount>=10000000));});
test('dashboard totals match full dataset and delayed query',async()=>{const a=await read('/api/stats'),b=await read('/api/shipments',{delayed:1,pageSize:1});assert.equal(a.total,500000);assert.equal(a.delayed,b.totalCount);for(const series of [a.byRegion,a.byStatus,a.monthly])assert.equal(series.reduce((s,r)=>s+r.total,0),a.total);assert.equal(a.bands.reduce((s,r)=>s+r.total,0),a.delayed);});
test('invalid sort, date, and page size are rejected',async()=>{for(const q of ['sort=id:desc','from=2026-02-31','pageSize=500000'])assert.equal((await fetch(base+'/api/shipments?'+q)).status,400);});
