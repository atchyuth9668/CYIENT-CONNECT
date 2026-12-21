'use server'
import { getAuthenticatedStaff } from '@/lib/server-supabase'
const message=(e:unknown)=>e instanceof Error?e.message:String(e)

export async function getDirectory() {
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin') throw new Error('Administrator access required.')
  const [schools,staff]=await Promise.all([
    supabase.from('schools').select('*').is('deleted_at',null).order('name'),
    supabase.from('staff_profiles').select('*').is('deleted_at',null).neq('role','admin').order('full_name'),
  ])
  if(schools.error || staff.error) throw new Error(schools.error?.message || staff.error!.message)
  return {schools:schools.data||[],staff:staff.data||[]}
}

export async function saveSchool(input:{id?:string;name:string;code:string;city:string;address:string;maps_url:string;latitude:number;longitude:number;geofence_radius_meters:number;is_active:boolean}) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    const {id,...fields}=input
    if(!fields.name.trim() || !fields.code.trim() || !Number.isFinite(fields.latitude) || !Number.isFinite(fields.longitude) || Math.abs(fields.latitude)>90 || Math.abs(fields.longitude)>180 || !Number.isInteger(fields.geofence_radius_meters) || fields.geofence_radius_meters<10) throw new Error('Enter a school name, code, valid coordinates and radius (at least 10 m).')
    if(fields.maps_url) {const url=new URL(fields.maps_url); if(url.protocol!=='https:') throw new Error('Use an HTTPS map link.')}
    const row={name:fields.name.trim(),code:fields.code.trim(),city:fields.city.trim()||null,address:fields.address.trim()||null,maps_url:fields.maps_url||null,latitude:fields.latitude,longitude:fields.longitude,geofence_radius_meters:fields.geofence_radius_meters,is_active:fields.is_active}
    const query=id?supabase.from('schools').update(row).eq('id',id).is('deleted_at',null):supabase.from('schools').insert(row)
    const {data,error}=await query.select('id').single()
    if(error) throw new Error(error.message)
    return {success:true,id:data.id}
  }catch(e){return {success:false,error:message(e)}}
}
export async function saveStaff(input:{id?:string;school_id:string;full_name:string;phone:string;email:string;role:'trainer'|'service_provider';is_active:boolean}) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    const {id,...row}=input
    if(!row.full_name.trim() || !row.school_id || !['trainer','service_provider'].includes(row.role)) throw new Error('Choose a school and enter the staff name.')
    const fields={school_id:row.school_id,role:row.role,is_active:row.is_active,full_name:row.full_name.trim(),email:row.email.trim()||null,phone:row.phone.trim()||null}
    const query=id?supabase.from('staff_profiles').update(fields).eq('id',id).neq('role','admin'):supabase.from('staff_profiles').insert(fields)
    const {data,error}=await query.select('id').single()
    if(error) throw new Error(error.message)
    return {success:true,id:data.id}
  }catch(e){return {success:false,error:message(e)}}
}
export async function linkStaffLogin(id:string,email:string){
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    const {error}=await supabase.rpc('link_staff_login',{profile_id:id,login_email:email})
    if(error) throw new Error(error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function getClasses(schoolId:string){
  const {supabase}=await getAuthenticatedStaff()
  return supabase.from('classes').select('*').eq('school_id',schoolId).eq('is_active',true).is('deleted_at',null).order('name')
}
export async function saveClass(schoolId:string,name:string,grade:string,section:string) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin' && (profile.role!=='trainer'||profile.school_id!==schoolId)) throw new Error('Not authorized for this school.')
    if(!name.trim()) throw new Error('Class name required.')
    const {error}=await supabase.from('classes').insert({school_id:schoolId,name:name.trim(),grade:grade.trim()||null,section:section.trim()||null})
    if(error) throw new Error(error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function saveStudent(input:{id?:string;school_id:string;class_id:string;full_name:string;roll_number:string;is_active:boolean}){
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin'&&(profile.role!=='trainer'||profile.school_id!==input.school_id)) throw new Error('Not authorized for this school.')
    if(!input.full_name.trim()||!input.class_id) throw new Error('Class and student name required.')
    const {id,...row}=input
    const q=id?supabase.from('students').update(row).eq('id',id).eq('school_id',row.school_id):supabase.from('students').insert(row)
    const {error}=await q.select('id').single()
    if(error) throw new Error(error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}

export async function getDashboardStats() {
  const {supabase,profile}=await getAuthenticatedStaff()
  const queries = [
    supabase.from('schools').select('id',{count:'exact',head:true}).is('deleted_at',null).eq('is_active',true),
    supabase.from('leave_requests').select('id',{count:'exact',head:true}).is('deleted_at',null).eq('status','pending'),
    supabase.from('issue_reports').select('id',{count:'exact',head:true}).is('deleted_at',null).not('status','in','(approved,rejected)'),
    supabase.from('staff_profiles').select('id',{count:'exact',head:true}).eq('role','trainer').eq('is_active',true).is('deleted_at',null),
  ]
  const [schools,leave,issues,trainers]=await Promise.all(queries)
  const responses=profile.role==='admin'?[schools,leave,issues,trainers]:profile.role==='trainer'?[schools,leave,issues]:[schools,issues]
  const error=responses.find(r=>r.error)?.error
  if(error) throw new Error(error.message)
  return profile.role==='admin' ? [{label:'Active schools',value:schools.count},{label:'Pending leave',value:leave.count},{label:'Open issues',value:issues.count},{label:'Active trainers',value:trainers.count}]
    : profile.role==='trainer'? [{label:'Assigned schools',value:schools.count},{label:'Pending leave',value:leave.count},{label:'Open issues',value:issues.count}]
    : [{label:'Assigned schools',value:schools.count},{label:'Open issues',value:issues.count}]
}
