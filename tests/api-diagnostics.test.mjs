import test from 'node:test'
import assert from 'node:assert/strict'
import {createApiDiagnostics} from '../src/lib/api-diagnostics.ts'

test('server generates unique correlation IDs and private cache headers',()=>{
 const a=createApiDiagnostics('mobile-workspace'),b=createApiDiagnostics('mobile-workspace')
 assert.notEqual(a.requestId,b.requestId)
 assert.match(a.requestId,/^[0-9a-f-]{36}$/)
 assert.equal(a.headers['X-Request-ID'],a.requestId)
 assert.equal(a.headers['Cache-Control'],'private, no-store')
})
test('logs only fixed numeric and allowlisted fields, never exception details or request input',()=>{
 const lines=[];let clock=100
 const ctx=createApiDiagnostics('mobile-admin',()=>clock,line=>lines.push(line))
 clock=174
 for(const code of [200,400,401,403,404,429,600,NaN])ctx.failure(code)
 assert.equal(lines.length,0)
 ctx.failure(503)
 assert.deepEqual(JSON.parse(lines[0]),{event:'api_failure',surface:'mobile-admin',status:503,requestId:ctx.requestId,durationMs:74})
 assert.throws(()=>createApiDiagnostics('https://example.invalid/?token=secret'),/Unknown diagnostics surface/)
})
