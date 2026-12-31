import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {assetInput,parseRosterCsv,promotionInput,triageInput} from '../src/lib/operations.ts'
import {curriculumInput} from '../src/lib/expansion.ts'
const id='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002'
test('mobile inventory rejects damaged quantity beyond stock and stale edits without version',()=>{
 const asset={school_id:id,asset_tag:'Q1',name:'Kit',category:'Robotics kits',quantity:4,damaged:2,minimum_stock:1,notes:''}
 assert(assetInput.safeParse(asset).success);assert(!assetInput.safeParse({...asset,damaged:5}).success);assert(!assetInput.safeParse({...asset,id}).success)
})
test('mobile curriculum rejects zero duration and unversioned edits',()=>{
 const topic={schoolId:id,classId:other,year:2026,title:'Robotics',objective:'',minutes:45,sequence:1}
 assert(curriculumInput.safeParse(topic).success);assert(!curriculumInput.safeParse({...topic,minutes:0}).success);assert(!curriculumInput.safeParse({...topic,id}).success)
})
test('roster preview validates quoted names, duplicate roll numbers and destination class',()=>{
 assert.deepEqual(parseRosterCsv('full_name,roll_number\n"Example, Student",001'),[{full_name:'Example, Student',roll_number:'001'}])
 assert.throws(()=>parseRosterCsv('full_name,roll_number\nA,01\nB,01'))
 assert(!promotionInput.safeParse({school_id:id,from_class_id:id,to_class_id:id,academic_year:2027,student_ids:[other]}).success)
})
test('issue triage accepts urgent, not critical',()=>{
 assert(triageInput.safeParse({id,priority:'urgent',due_on:null,assigned_provider_id:null}).success)
 assert(!triageInput.safeParse({id,priority:'critical',due_on:null,assigned_provider_id:null}).success)
})
test('new mobile write operations guard admin roles and session details check trainer ownership',()=>{
 const api=readFileSync(new URL('../src/app/api/mobile/v1/route.ts',import.meta.url),'utf8')
 for(const action of ['save_asset','save_curriculum','preview_roster','import_roster','promote_roster','save_triage'])assert(api.includes("z.literal('"+action+"')")&&api.includes("case '"+action+"'"))
 assert.match(api,/\['save_asset','save_curriculum','preview_roster','import_roster','promote_roster','save_triage','save_oversight','reset_oversight'\]\.includes\(body.action\)&&profile.role!=='admin'/)
 assert.match(api,/detail.session.trainer_id!==profile.id/)
})
