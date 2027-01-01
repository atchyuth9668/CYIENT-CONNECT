import {createApiDiagnostics} from '@/lib/api-diagnostics'
import {NextRequest,NextResponse} from 'next/server'
import {z} from 'zod'
import type {School,StaffProfile} from '@/types/database'
import {getAuthenticatedStaff,withMobileAuth,StaffAccessError} from '@/lib/server-supabase'
import {getDirectory,saveSchool,deleteSchool,restoreDeleted,permanentlyDeleteSchool,saveStaff,deleteStaff,permanentlyDeleteStaff,createTrainerLogin,resetStaffLogin} from '@/actions/management'
import {getSchoolOverview,replaceTrainer} from '@/actions/trainer-history'
import {saveServiceProvider,provisionServiceProvider,archiveServiceProvider} from '@/actions/service-providers'
import {getAdminAttendanceOptions,getAdminAttendancePage} from '@/actions/admin-attendance'
import {getAdminRosterOptions,getAdminStudentPage} from '@/actions/roster-directory'

const id=z.string().uuid()
const optionalId=z.union([id,z.literal('')])
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const optionalDate=z.union([date,z.literal('')])
const page=z.coerce.number().int().min(0).max(100000)
const contact=z.object({full_name:z.string().trim().min(1).max(150),phone:z.string().trim().max(25),email:z.string().trim().max(254)})
const school=z.object({id:id.optional(),name:z.string().trim().min(1).max(200),code:z.string().trim().min(1).max(60),city:z.string().trim().max(150),region:z.string().trim().max(100).optional(),address:z.string().trim().max(1000),maps_url:z.string().trim().max(4000),geofence_radius_meters:z.number().int().min(10).max(100000),max_gps_accuracy_meters:z.number().int().min(10).max(500),is_active:z.boolean(),trainer:contact.optional()})
const staff=contact.extend({id,school_id:optionalId,role:z.literal('trainer'),is_active:z.boolean()})
const provider=contact.extend({id:id.optional(),is_active:z.boolean()})
const operation=z.discriminatedUnion('action',[
 z.object({action:z.literal('save_school'),input:school}),
 z.object({action:z.literal('archive_school'),id}),
 z.object({action:z.literal('purge_school'),id,confirmation:z.string().min(1).max(60)}),
 z.object({action:z.literal('restore_school'),id}),
 z.object({action:z.literal('save_staff'),input:staff}),
 z.object({action:z.literal('archive_staff'),id}),
 z.object({action:z.literal('purge_staff'),id,confirmation:z.string().min(1).max(254)}),
 z.object({action:z.literal('restore_staff'),id}),
 z.object({action:z.literal('provision_staff'),id}),
 z.object({action:z.literal('reset_staff'),id}),
 z.object({action:z.literal('replace_trainer'),input:z.object({schoolId:id,outgoingId:id,incomingId:optionalId,name:z.string().max(150),phone:z.string().max(25),email:z.string().max(254),lastDay:date,joiningDay:date,reason:z.string().trim().min(1).max(1000),leftOrganization:z.boolean()})}),
 z.object({action:z.literal('save_provider'),input:provider}),
 z.object({action:z.literal('provision_provider'),id}),
 z.object({action:z.literal('archive_provider'),id}),
])
async function admin(req:NextRequest,work:()=>Promise<unknown>){
 const diagnostic=createApiDiagnostics('mobile-admin')
 const reply=(data:unknown,status=200)=>{diagnostic.failure(status);return NextResponse.json(data,{status,headers:diagnostic.headers})}
 const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{20,8192})$/i)?.[1]
 if(!token)return reply({error:'Sign in first.'},401)
 try{return await withMobileAuth(token,async()=>{const {profile}=await getAuthenticatedStaff();if(profile.role!=='admin')throw new StaffAccessError('Administrator access required.',403);return reply(await work())})}
 catch(e){if(e instanceof StaffAccessError)return reply({error:e.message},e.status);if(e instanceof z.ZodError)return reply({error:'Check the required fields and try again.'},400);return reply({error:'Request could not be completed. Refresh the directory before retrying.'},500)}
}
export async function GET(req:NextRequest){return admin(req,async()=>{
 const p=(name:string)=>req.nextUrl.searchParams.get(name)||''
 switch(p('action')){
  case 'directory':{
   const data=await getDirectory()
   const school=(s:School)=>({id:s.id,name:s.name,code:s.code,city:s.city,region:s.region,address:s.address,maps_url:s.maps_url,geofence_radius_meters:s.geofence_radius_meters,max_gps_accuracy_meters:s.max_gps_accuracy_meters,is_active:s.is_active,deleted_at:s.deleted_at})
   const person=(s:StaffProfile)=>({id:s.id,full_name:s.full_name,email:s.email,phone:s.phone,school_id:s.school_id,role:s.role,is_active:s.is_active,deleted_at:s.deleted_at,has_login:!!s.user_id})
   return {schools:data.schools.map(school),archivedSchools:data.deletedSchools.map(school),staff:data.staff.filter(s=>['trainer','service_provider'].includes(s.role)).map(person),archivedStaff:data.deletedStaff.filter(s=>s.role==='trainer').map(person)}
  }
  case 'school_overview':return getSchoolOverview(id.parse(p('schoolId')))
  case 'attendance_options':return getAdminAttendanceOptions()
  case 'attendance_page':return getAdminAttendancePage({schoolId:optionalId.parse(p('schoolId')),trainerId:optionalId.parse(p('trainerId')),from:optionalDate.parse(p('from')),to:optionalDate.parse(p('to')),status:z.enum(['all','present','late','absent']).parse(p('status')||'all'),page:page.parse(p('page')||0)})
  case 'roster_options':return getAdminRosterOptions()
  case 'student_page':return getAdminStudentPage({schoolId:optionalId.parse(p('schoolId')),classId:optionalId.parse(p('classId')),search:z.string().max(100).parse(p('search')),status:z.enum(['all','active','inactive']).parse(p('status')||'all'),page:page.parse(p('page')||0)})
  default:throw new z.ZodError([])
 }
})}
export async function POST(req:NextRequest){return admin(req,async()=>{
 const raw=await req.text()
 if(raw.length>20000)throw new z.ZodError([])
 let payload:unknown
 try{payload=JSON.parse(raw)}catch{throw new z.ZodError([])}
 const body=operation.parse(payload)
 // Never allow a trainer-specific operation to target an admin or provider.
 if('id' in body&&['archive_staff','purge_staff','restore_staff','provision_staff','reset_staff'].includes(body.action)){
  const {supabase}=await getAuthenticatedStaff()
  const {data,error}=await supabase.from('staff_profiles').select('role').eq('id',body.id).maybeSingle()
  if(error||data?.role!=='trainer')throw new StaffAccessError('Trainer account required.',403)
 }
 switch(body.action){
  case 'save_school':return saveSchool(body.input)
  case 'archive_school':return deleteSchool(body.id)
  case 'purge_school':return permanentlyDeleteSchool(body.id,body.confirmation)
  case 'restore_school':return restoreDeleted('school',body.id)
  case 'save_staff':{
   const {supabase}=await getAuthenticatedStaff()
   const {data,error}=await supabase.from('staff_profiles').select('role').eq('id',body.input.id).maybeSingle()
   if(error||data?.role!=='trainer')throw new StaffAccessError('Trainer account required.',403)
   return saveStaff(body.input)
  }
  case 'archive_staff':return deleteStaff(body.id)
  case 'purge_staff':return permanentlyDeleteStaff(body.id,body.confirmation)
  case 'restore_staff':return restoreDeleted('staff',body.id)
  case 'provision_staff':return createTrainerLogin(body.id)
  case 'reset_staff':return resetStaffLogin(body.id)
  case 'replace_trainer':return replaceTrainer(body.input)
  case 'save_provider':return saveServiceProvider(body.input)
  case 'provision_provider':return provisionServiceProvider(body.id)
  case 'archive_provider':return archiveServiceProvider(body.id)
 }
})}
