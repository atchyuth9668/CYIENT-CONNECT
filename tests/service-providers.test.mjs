import test from 'node:test'
import assert from 'node:assert/strict'
import {validateProviderInput} from '../src/lib/service-providers.ts'
const a='20000000-0000-0000-0000-000000000001',b='20000000-0000-0000-0000-000000000002'
const provider={full_name:' Service Engineer ',phone:'+91 9876543210',email:'SUPPORT@example.test ',schoolIds:[a,b,a],is_active:true}
test('provider details are normalized and duplicate school assignments removed',()=>{
 const result=validateProviderInput(provider)
 assert.equal(result.full_name,'Service Engineer')
 assert.equal(result.email,'support@example.test')
 assert.deepEqual(result.schoolIds,[a,b])
 assert.deepEqual(validateProviderInput({...provider,schoolIds:[]}).schoolIds,[])
})
test('invalid provider details or forged school IDs are rejected',()=>{
 for(const changes of [{full_name:''},{email:'no-email'},{phone:'abc'},{schoolIds:['not-a-uuid']},{id:'fake'},{is_active:'true'}])assert.throws(()=>validateProviderInput({...provider,...changes}))
})
