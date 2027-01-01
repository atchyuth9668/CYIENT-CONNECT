// Read-only smoke for a local build or explicitly chosen deployment.
// No user credentials, student data, or mutation payloads are sent.
import assert from 'node:assert/strict'
const base = new URL(process.env.CYIENT_SMOKE_URL || 'http://127.0.0.1:3000')
assert.ok(base.protocol === 'https:' || (base.protocol === 'http:' && base.hostname === '127.0.0.1'), 'Use HTTPS or localhost')
assert.equal(base.pathname, '/')
assert.equal(base.username,'')
assert.equal(base.password,'')
assert.equal(base.search,'')
assert.equal(base.hash,'')
async function probe(path,method='GET'){
 return fetch(new URL(path,base),{method,redirect:'manual',signal:AbortSignal.timeout(15000),...(method==='POST'?{headers:{'Content-Type':'application/json'},body:'{}'}:{})})
}
const health=await probe('/api/health')
assert.equal(health.status,200)
assert.match(health.headers.get('cache-control')||'',/no-store/)
assert.deepEqual(await health.json(),{status:'ok'})
console.log('PASS: runtime liveness without data disclosure')
for(const [path,method] of [['/api/mobile/v1?action=profile','GET'],['/api/mobile/v1/admin?action=directory','GET'],['/api/mobile/v1/admin/attendance-report','POST']]){
 const r=await probe(path,method)
 assert.equal(r.status,401,path)
 assert.match(r.headers.get('cache-control')||'',/no-store/)
 assert.match(r.headers.get('x-request-id')||'',/^[0-9a-f-]{36}$/)
 assert.deepEqual(await r.json(),{error:'Sign in first.'})
 console.log('PASS: unauthenticated access denied — '+path)
}
