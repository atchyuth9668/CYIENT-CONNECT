import {validateProfile,type ProfileInput} from './profile.ts'
import type {SupabaseClient} from '@supabase/supabase-js'
export type School={id:string;name:string;code:string;is_active:boolean}
export type RosterClass={id:string;name:string;grade:string|null;section:string|null;is_active:boolean}
export type RosterStudent={id:string;full_name:string;roll_number:string|null;is_active:boolean}
export type AccountDetails={full_name:string;email:string;phone:string|null;date_of_birth:string|null;address:string|null;joining_date?:string|null;photo?:string|null;school:School|null}
export type ClassInput={name:string;grade:string;section:string|null}
export function classRecord(gradeInput:string,sectionInput:string):ClassInput{
 let grade=gradeInput.trim().replace(/\s+/g,' ').replace(/^(?:class|grade)\s+/i,'').trim()
 const section=sectionInput.trim().replace(/\s+/g,' ').replace(/^section\s+/i,'').trim().toUpperCase()
 const numeric=grade.match(/^(\d{1,2})(?:st|nd|rd|th)?$/i)
 if(numeric)grade=String(Number(numeric[1]))
 if(!grade||grade.length>40||section.length>20||/[\u0000-\u001f\u007f]/.test(grade+section))throw new Error('Enter a valid class and optional section.')
 return {name:(/^\d+$/.test(grade)?'Grade '+grade:grade)+(section?' - '+section:''),grade,section:section||null}
}
const key=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase()
export function sameClass(a:RosterClass,b:ClassInput){
 if(key(a.name)===key(b.name))return true
 if(!a.grade)return false
 try{const n=classRecord(a.grade,a.section||'');return key(n.grade)===key(b.grade)&&key(n.section||'')===key(b.section||'')}catch{return false}
}
export function studentRecord(name:string,roll:string,students:RosterStudent[],id:string){
 const full_name=name.trim().replace(/\s+/g,' '),roll_number=roll.trim()||null
 if(!full_name||full_name.length>150||/[\u0000-\u001f\u007f]/.test(full_name))throw new Error('Enter the student’s full name.')
 if(roll_number&&(roll_number.length>40||/[\u0000-\u001f\u007f]/.test(roll_number)))throw new Error('Enter a valid roll number.')
 if(roll_number&&students.some(s=>s.id!==id&&s.roll_number&&key(s.roll_number)===key(roll_number)))throw new Error('This roll number is already used in this class.')
 return {full_name,roll_number}
}
export interface RosterSource{
 school():Promise<School>
 classes():Promise<RosterClass[]>
 students(classId:string):Promise<RosterStudent[]>
 saveClass(id:string,record:ClassInput):Promise<void>
 saveStudent(classId:string,id:string,record:{full_name:string;roll_number:string|null},editing:boolean):Promise<void>
}
async function pages<T>(fetchPage:(from:number,to:number)=>PromiseLike<{data:T[]|null;error:unknown}>):Promise<T[]>{
 const rows:T[]=[]
 for(let from=0;;from+=500){const {data,error}=await fetchPage(from,from+499);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<500)return rows}
}
const classFields='id,name,grade,section,is_active'
const studentFields='id,full_name,roll_number,is_active'
async function schoolById(db:SupabaseClient,id:string){const {data,error}=await db.from('schools').select('id,name,code,is_active').eq('id',id).is('deleted_at',null).single();if(error)throw error;return data as School}
export async function accountDetails(db:SupabaseClient,staffId:string,userId:string):Promise<AccountDetails>{
 const {data,error}=await db.from('staff_profiles').select('full_name,email,phone,school_id').eq('id',staffId).eq('user_id',userId).is('deleted_at',null).single()
 if(error)throw error
 const {data:personal,error:privateError}=await db.rpc('my_personal_details')
 if(privateError)throw new Error('Could not load personal details. Try again.')
 return {full_name:data.full_name,email:data.email,phone:data.phone,date_of_birth:personal?.date_of_birth??null,address:personal?.address??null,joining_date:personal?.joining_date??null,school:data.school_id?await schoolById(db,data.school_id):null}
}
export function createRosterSource(db:SupabaseClient,schoolId:string):RosterSource{
 const classes=()=>pages<RosterClass>((a,b)=>db.from('classes').select(classFields).eq('school_id',schoolId).is('deleted_at',null).order('name').order('id').range(a,b))
 const students=(classId:string)=>pages<RosterStudent>((a,b)=>db.from('students').select(studentFields).eq('school_id',schoolId).eq('class_id',classId).is('deleted_at',null).order('full_name').order('id').range(a,b))
 return {
  school:()=>schoolById(db,schoolId),classes,students,
  async saveClass(id,record){
   const rows=await classes()
   if(rows.some(x=>x.id!==id&&sameClass(x,record)))throw new Error('That class and section already exists.')
   const previous=rows.find(x=>x.id===id)
   if(previous){if(sameClass(previous,record))return;throw new Error('The class may have been saved. Refresh before adding another.')}
   const {error}=await db.from('classes').insert({id,school_id:schoolId,...record,is_active:true}).select('id').single()
   if(error)throw error
  },
  async saveStudent(classId,id,record,editing){
   const cl=(await classes()).find(x=>x.id===classId&&x.is_active)
   if(!cl)throw new Error('This class is no longer active.')
   const rows=await students(classId),validated=studentRecord(record.full_name,record.roll_number||'',rows,id),previous=rows.find(x=>x.id===id)
   if(!editing&&previous){if(previous.full_name===validated.full_name&&previous.roll_number===validated.roll_number)return;throw new Error('This student may have been saved. Refresh the list before retrying.')}
   if(editing&&(!previous||!previous.is_active))throw new Error('This student is no longer active.')
   const {error}=editing
    ?await db.from('students').update(validated).eq('id',id).eq('school_id',schoolId).eq('class_id',classId).eq('is_active',true).is('deleted_at',null).select('id').single()
    :await db.from('students').insert({id,school_id:schoolId,class_id:classId,...validated,is_active:true}).select('id').single()
   if(error)throw error
  }
 }
}
export function humanError(e:unknown){return typeof e==='object'&&e!==null&&'message' in e?String(e.message):'Unable to complete the request. Try again.'}

export async function saveAccountDetails(db:SupabaseClient,input:ProfileInput){const args=validateProfile(input);const {error}=await db.rpc('save_my_personal_details',args);if(error)throw new Error('Could not save profile. Sign in again or try later.');return args.p_name}
