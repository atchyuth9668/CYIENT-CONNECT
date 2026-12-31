import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assetQr,parseAssetQr,oversightInput,advanceInput,isOversight} from '../src/lib/expansion.ts'
const id='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',id2='bbbbbbbb-bbbb-4bbb-abbb-bbbbbbbbbbbb'
test('QR labels contain only an opaque ID and reject URLs and arbitrary codes',()=>{assert.equal(parseAssetQr(assetQr(id)),id);for(const s of ['https://evil.example/'+id,'cyient:asset:bad',assetQr(id)+'/extra'])assert.throws(()=>parseAssetQr(s))})
test('school coordinator scope is exactly one school; regional scope distinct',()=>{const base={id,region:'Test region',role:'school_coordinator',schools:[id],active:true};assert(oversightInput.safeParse(base).success);assert(!oversightInput.safeParse({...base,schools:[id,id2]}).success);assert(oversightInput.safeParse({...base,role:'regional_manager',schools:[id,id2]}).success);assert(!oversightInput.safeParse({...base,role:'regional_manager',schools:[id,id]}).success);assert(isOversight('regional_manager'));assert(!isOversight('trainer'))})
test('curriculum completion requires session evidence',()=>{assert(!advanceInput.safeParse({id,status:'completed',sessionId:null}).success);assert(advanceInput.safeParse({id,status:'completed',sessionId:id2}).success);assert(advanceInput.safeParse({id,status:'in_progress',sessionId:null}).success)})
