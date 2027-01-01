'use server'
import { getAuthenticatedStaff, trainerAccountOperation } from '@/lib/server-supabase'
import { DEFAULT_GPS_ACCURACY_METERS, isValidGpsAccuracyLimit } from '@/lib/gps-settings'
import { resolveMapsLocation } from '@/lib/maps-location'
import { classRecord, sameClass } from '@/lib/roster-directory'
const message=(e:unknown)=>e instanceof Error?e.message:String(e)

export async function getDirectory() {
  const {supabase,profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin') throw new Error('Administrator access required.')
  async function pages(table:'schools'|'staff_profiles'){
    const all=[]
    for(let i=0;;i+=500){
      let q=supabase.from(table).select('*').order('id').range(i,i+499)
      if(table==='staff_profiles')q=q.neq('role','admin')
      const {data,error}=await q
      if(error)throw new Error(error.message)
      all.push(...(data||[]))
      if(!data||data.length<500)return all
    }
  }
  const [schools,staff]=await Promise.all([pages('schools'),pages('staff_profiles')])
  schools.sort((a,b)=>a.name.localeCompare(b.name));staff.sort((a,b)=>a.full_name.localeCompare(b.full_name))
  return {schools:schools.filter(s=>!s.deleted_at),staff:staff.filter(s=>!s.deleted_at),deletedSchools:schools.filter(s=>s.deleted_at),deletedStaff:staff.filter(s=>s.deleted_at)}
}

type SchoolInput={id?:string;name:string;code:string;region?:string;city:string;address:string;maps_url:string;geofence_radius_meters:number;max_gps_accuracy_meters?:number;is_active:boolean;trainer?:{full_name:string;phone:string;email:string}}
export async function saveSchool(input:SchoolInput) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    const {id,trainer,region,...fields}=input
    const regionValue=region===undefined?undefined:region.trim().replace(/\s+/g,' ')
    if(regionValue!==undefined&&(regionValue.length>100||(!id&&!regionValue)))throw new Error('Enter a valid region (up to 100 characters).')
    if(!fields.name.trim() || !fields.code.trim() || !Number.isInteger(fields.geofence_radius_meters) || fields.geofence_radius_meters<10) throw new Error('Enter a school name, code and radius (at least 10 m).')
    const maxAccuracy = fields.max_gps_accuracy_meters ?? DEFAULT_GPS_ACCURACY_METERS
    if(!isValidGpsAccuracyLimit(maxAccuracy)) throw new Error('GPS accuracy limit must be a whole number between 10 and 500 metres.')
    const maps_url=fields.maps_url.trim()
    if(!id && (!trainer?.full_name.trim() || !trainer.phone.trim() || !trainer.email.trim()))throw new Error('Enter the trainer name, mobile number and login email.')
    if(trainer?.phone && (!/^\+?[0-9 ()-]{7,25}$/.test(trainer.phone.trim()) || !/^\d{7,15}$/.test(trainer.phone.replace(/[^0-9]/g,''))))throw new Error('Enter a valid trainer mobile number.')
    if(trainer?.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trainer.email.trim()))throw new Error('Enter a valid trainer email address.')
    // Existing schools without a Maps link can still be edited using their stored location.
    // For new schools or a changed Maps link, always derive the coordinates on the server.
    let location:{latitude:number;longitude:number}
    if(id){
      const {data:existing,error}=await supabase.from('schools').select('maps_url,latitude,longitude').eq('id',id).is('deleted_at',null).single()
      if(error||!existing)throw new Error('School not found.')
      if(maps_url===(existing.maps_url||'')) location={latitude:existing.latitude,longitude:existing.longitude}
      else if(!maps_url)throw new Error('Enter a Google Maps link for the school.')
      else location=await resolveMapsLocation(maps_url)
    }else{
      if(!maps_url)throw new Error('Enter a Google Maps link for the school.')
      location=await resolveMapsLocation(maps_url)
    }
    const row={...(regionValue!==undefined?{region:regionValue||null}:{}),name:fields.name.trim(),code:fields.code.trim(),city:fields.city.trim()||null,address:fields.address.trim()||null,maps_url:maps_url||null,...location,geofence_radius_meters:fields.geofence_radius_meters,max_gps_accuracy_meters:maxAccuracy,is_active:fields.is_active}
    if(id){
      const {data,error}=await supabase.from('schools').update(row).eq('id',id).is('deleted_at',null).select('id').single()
      if(error)throw new Error(error.message)
      return {success:true,id:data.id}
    }
    return await trainerAccountOperation(supabase,{action:'create_school',school:row,trainer:{full_name:trainer!.full_name.trim(),phone:trainer!.phone.trim(),email:trainer!.email.trim()}})
  }catch(e){return {success:false,error:message(e)}}
}
export async function saveStaff(input:{id?:string;school_id:string;full_name:string;phone:string;email:string;role:'trainer'|'service_provider';is_active:boolean}) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    const {id,...row}=input
    if(!row.full_name.trim() || (!id&&!row.school_id) || row.role!=='trainer') throw new Error('Choose a school and enter the trainer name.')
    const email=row.email.trim().toLowerCase()
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error('Enter a valid login email.')
    const fields={school_id:row.school_id||null,role:'trainer' as const,is_active:row.is_active,full_name:row.full_name.trim(),email:email||null,phone:row.phone.trim()||null}
    if(id)return await trainerAccountOperation(supabase,{action:'update_trainer',profileId:id,trainer:fields})
    if(row.school_id){const {data:school,error:schoolError}=await supabase.from('schools').select('id').eq('id',row.school_id).is('deleted_at',null).maybeSingle()
      if(schoolError||!school)throw new Error('Select a school that has not been deleted.')}
    const query=supabase.from('staff_profiles').insert(fields)
    const {data,error}=await query.select('id').single()
    if(error) throw new Error(error.message)
    return {success:true,id:data.id}
  }catch(e){return {success:false,error:message(e)}}
}
export async function deleteSchool(id:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')throw new Error('Administrator access required.')
    const {error}=await supabase.rpc('archive_school',{target_id:id})
    if(error)throw new Error(error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function permanentlyDeleteSchool(id:string,confirmationCode:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')throw new Error('Administrator access required.')
    if(typeof confirmationCode!=='string'||!confirmationCode)throw new Error('Enter the school code to confirm permanent deletion.')
    const {error}=await supabase.rpc('purge_archived_school',{target_id:id,confirmation_code:confirmationCode})
    if(error)throw new Error(error.code==='23503'?'This school has linked historical data, including robotics sessions. Keep it archived.':error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function deleteStaff(id:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')throw new Error('Administrator access required.')
    const {error}=await supabase.rpc('archive_staff',{target_id:id})
    if(error)throw new Error(error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function permanentlyDeleteStaff(id:string,confirmationText:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')throw new Error('Administrator access required.')
    if(typeof confirmationText!=='string'||!confirmationText)throw new Error('Enter the staff email or name to confirm permanent deletion.')
    const {error}=await supabase.rpc('purge_archived_staff',{target_id:id,confirmation_text:confirmationText})
    if(error)throw new Error(error.code==='23503'?'This trainer has linked historical data, including robotics sessions. Keep the profile archived.':error.message)
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function restoreDeleted(kind:'school'|'staff',id:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')throw new Error('Administrator access required.')
    if(kind!=='school'&&kind!=='staff')throw new Error('Invalid record type.')
    // Keep restored records inactive so restoration never silently re-enables login or attendance.
    const changes={deleted_at:null,is_active:false}
    if(kind==='school'){
      const {data,error}=await supabase.from('schools').update(changes).eq('id',id).not('deleted_at','is',null).select('id').maybeSingle()
      if(error||!data)throw new Error(error?.message||'Deleted school not found.')
    }else{
      const {data,error}=await supabase.from('staff_profiles').update(changes).eq('id',id).neq('role','admin').not('deleted_at','is',null).select('id').maybeSingle()
      if(error||!data)throw new Error(error?.message||'Deleted staff not found.')
    }
    return {success:true}
  }catch(e){return {success:false,error:message(e)}}
}
export async function createTrainerLogin(id:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin') throw new Error('Administrator access required.')
    return await trainerAccountOperation(supabase,{action:'provision_staff',profileId:id})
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
export async function saveClass(schoolId:string,grade:string,section:string) {
  try {
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin' && (profile.role!=='trainer'||profile.school_id!==schoolId)) throw new Error('Not authorized for this school.')
    const record=classRecord(grade,section)
    // A previously created class may have a manually entered name. Compare
    // its grade and section as well as the generated label within this school.
    for(let offset=0;;offset+=500){
      const {data,error}=await supabase.from('classes').select('name,grade,section').eq('school_id',schoolId).is('deleted_at',null).order('id').range(offset,offset+499)
      if(error)throw new Error('Unable to check existing classes. Please retry.')
      if(data?.some(c=>sameClass(c,record)))throw new Error(record.name+' already exists at this school.')
      if(!data||data.length<500)break
    }
    const {error}=await supabase.from('classes').insert({school_id:schoolId,...record})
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
    : [{label:'Active schools',value:schools.count},{label:'Open issues',value:issues.count}]
}

export async function resetStaffLogin(id:string){
  try{
    const {supabase,profile}=await getAuthenticatedStaff()
    if(profile.role!=='admin')throw new Error('Administrator access required.')
    return await trainerAccountOperation(supabase,{action:'reset_staff_login',profileId:id})
  }catch(e){return {success:false,error:message(e)}}
}

// The directory only transfers one bounded page. Existing getDirectory is
// retained for replacement/selectors and compatibility with older APKs.
export async function getDirectoryPage(input:{section:'schools'|'trainers';archived:boolean;search:string;page:number;region?:string}){
 const {supabase,profile}=await getAuthenticatedStaff()
 if(profile.role!=='admin')throw new Error('Administrator access required.')
 if(!['schools','trainers'].includes(input.section)||typeof input.archived!=='boolean'||typeof input.search!=='string'||!Number.isInteger(input.page)||input.page<0||input.page>100000)throw new Error('Invalid directory filters.')
 const school=input.section==='schools',table=school?'schools':'staff_profiles',size=20
 const selectedRegion=(input.region||'').trim().slice(0,100)
 const schoolColumns='id,name,code,city,region,address,is_active,deleted_at',trainerColumns='id,full_name,email,phone,school_id,is_active,user_id,deleted_at'
 let q=supabase.from(table).select(school?schoolColumns:trainerColumns+(selectedRegion?',region_school:schools!staff_profiles_school_id_fkey!inner(region)':''),{count:'exact'})
 if(selectedRegion){const literal=selectedRegion.replace(/[\\%_*]/g,c=>'\\'+c);q=q.ilike(school?'region':'region_school.region',literal)}
 let archive=supabase.from(table).select('id',{count:'exact',head:true}).not('deleted_at','is',null)
 if(!school){q=q.eq('role','trainer');archive=archive.eq('role','trainer')}
 q=input.archived?q.not('deleted_at','is',null):q.is('deleted_at',null)
 const term=input.search.trim().slice(0,100)
 if(term){const literal=term.replace(/[\\%_*]/g,c=>'\\'+c),pattern=JSON.stringify('%'+literal+'%');q=q.or((school?['name','code','city']:['full_name','email','phone']).map(k=>k+'.ilike.'+pattern).join(','))}
 const [{data,error,count},arch]=await Promise.all([q.order(school?'name':'full_name').order('id').range(input.page*size,input.page*size+size-1),archive])
 if(error||arch.error)throw new Error('Unable to load directory.')
 // Only fetch names for the current page, never the complete school directory.
 const rows=(data||[]) as unknown as Array<{id:string;school_id?:string|null;[k:string]:unknown}>
 const ids=[...new Set(rows.flatMap(r=>r.school_id?[r.school_id]:[]))]
 const names=ids.length?await supabase.from('schools').select('id,name').in('id',ids):null
 if(names?.error)throw new Error('Unable to load assigned schools.')
 const map=new Map((names?.data||[]).map(s=>[s.id,s.name]))
 const regions=new Map<string,string>()
 for(let offset=0;;offset+=500){const {data,error}=await supabase.from('schools').select('region').not('region','is',null).order('id').range(offset,offset+499);if(error)throw new Error('Unable to load regions.');for(const r of data||[]){if(r.region)regions.set(r.region.toLowerCase(),r.region)}if(!data||data.length<500)break}
 return {regions:[...regions.values()].sort((a,b)=>a.localeCompare(b)),rows:rows.map(r=>({...r,school_name:r.school_id?map.get(r.school_id)||null:null})),count:count||0,archivedCount:arch.count||0,pageSize:size}
}
