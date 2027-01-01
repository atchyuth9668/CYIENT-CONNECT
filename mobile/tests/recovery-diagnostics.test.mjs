import test from 'node:test'
import assert from 'node:assert/strict'
import {createRecoveryEvent,parseRecoveryEvent,serverFailureMessage,validatedReference} from '../recoveryDiagnostics.ts'
const id='a1234567-1234-1234-1234-123456789abc'
const at='2027-01-01T03:30:00.000Z'
test('local recovery metadata contains only validated opaque reference and timestamp',()=>{
 const event=createRecoveryEvent(id,at)
 assert.deepEqual(event,{kind:'render-recovery',reference:id,occurredAt:at})
 assert.deepEqual(parseRecoveryEvent(JSON.stringify({...event,email:'test@example.invalid',token:'never-store'})),event)
 assert.equal(parseRecoveryEvent('x'.repeat(501)),null)
 assert.equal(createRecoveryEvent('Bearer secret',at),null)
 assert.equal(createRecoveryEvent(id,'2027-02-31T00:00:00.000Z'),null)
})
test('opaque server reference is appended only for a validated 5xx response',()=>{
 assert.equal(serverFailureMessage(503,id,'Try again'),'Try again Reference: '+id)
 for(const status of [200,400,401,403,429])assert.equal(serverFailureMessage(status,id,'Try again'),'Try again')
 assert.equal(serverFailureMessage(500,'raw-user-data','Try again'),'Try again')
 assert.equal(validatedReference(id.toUpperCase()),id)
})
