// Local-only bounded concurrency and anonymous access checks. No real user data.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { randomUUID } from 'node:crypto'
const base = new URL(process.env.CYIENT_SMOKE_URL || 'http://127.0.0.1:3073')
assert.equal(base.protocol, 'http:')
assert.equal(base.hostname, '127.0.0.1')
assert.equal(base.pathname, '/')
assert.equal(base.username + base.password + base.search + base.hash, '')
const routes = [
 ['/api/health','GET',200,{status:'ok'}],
 ['/api/mobile/v1?action=profile','GET',401,{error:'Sign in first.'}],
 ['/api/mobile/v1/admin?action=directory','GET',401,{error:'Sign in first.'}],
 ['/api/mobile/v1/admin/attendance-report','POST',401,{error:'Sign in first.'}],
]
const ids = new Set(), durations = []
const concurrency = 8, rounds = 10
async function probe(i) {
 const [path,method,status,payload] = routes[i % routes.length]
 const start = performance.now(), suppliedId = randomUUID()
 const response = await fetch(new URL(path,base), {
  method, redirect:'manual', signal:AbortSignal.timeout(15000),
  headers:{'x-request-id':suppliedId,...(method==='POST'?{'Content-Type':'application/json'}:{})},
  ...(method==='POST'?{body:'{}'}:{})
 })
 assert.equal(response.status,status,path)
 assert.match(response.headers.get('cache-control')||'',/no-store/)
 assert.deepEqual(await response.json(),payload)
 if(status===401) {
  const id=response.headers.get('x-request-id')||''
  assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  assert.notEqual(id,suppliedId)
  assert.ok(!ids.has(id),'request ID reused')
  ids.add(id)
 }
 durations.push(performance.now()-start)
}
for(let round=0;round<rounds;round++) {
 await Promise.all(Array.from({length:concurrency},(_,i)=>probe(round*concurrency+i)))
}
durations.sort((a,b)=>a-b)
const percentile=p=>Math.round(durations[Math.ceil(p*durations.length)-1])
console.log(JSON.stringify({requests:durations.length,concurrency,uniqueProtectedRequestIds:ids.size,p50Ms:percentile(.5),p95Ms:percentile(.95),maxMs:Math.round(durations.at(-1))}))
