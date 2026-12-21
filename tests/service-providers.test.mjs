import test from 'node:test'
import assert from 'node:assert/strict'
import {validateProviderInput} from '../src/lib/service-providers.ts'
const provider={full_name:' Service Engineer ',phone:'+91 9876543210',email:'SUPPORT@example.test ',is_active:true}
test('provider details are normalized without selecting schools',()=>{
 const result=validateProviderInput(provider)
 assert.equal(result.full_name,'Service Engineer')
 assert.equal(result.email,'support@example.test')
 assert.equal(result.is_active,true)
 assert.equal('schoolIds' in result,false)
})
test('legacy school fields cannot restrict automatic coverage',()=>{
 const result=validateProviderInput({...provider,schoolIds:['not-a-uuid']})
 assert.equal('schoolIds' in result,false)
})
test('invalid provider details and account status are rejected',()=>{
 for(const changes of [{full_name:''},{email:'no-email'},{phone:'abc'},{id:'fake'},{is_active:'true'}])assert.throws(()=>validateProviderInput({...provider,...changes}))
})
