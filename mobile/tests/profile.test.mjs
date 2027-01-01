import test from 'node:test'
import assert from 'node:assert/strict'
import {validateProfile} from '../profile.ts'
test('profile fields are strictly validated, optional values clear safely',()=>{
 const profile={full_name:' Test Name ',phone:'',date_of_birth:'',address:''}
 assert.deepEqual(validateProfile(profile,'2026-12-25'),{p_name:'Test Name',p_phone:null,p_birth:null,p_address:null})
 for(const date_of_birth of ['2026-02-30','2027-01-01','1899-12-31','bad'])assert.throws(()=>validateProfile({...profile,date_of_birth},'2026-12-25'))
 assert.throws(()=>validateProfile({...profile,phone:'text'}))
 assert.equal(validateProfile({...profile,date_of_birth:'2000-02-29'}).p_birth,'2000-02-29')
})
