import {createApiDiagnostics} from '@/lib/api-diagnostics'
import {NextRequest,NextResponse} from 'next/server'
import {z} from 'zod'
import {withMobileAuth,getAuthenticatedStaff,StaffAccessError} from '@/lib/server-supabase'
import {getAttendanceMonth} from '@/actions/attendance-policy'
import {validMonth} from '@/lib/attendance-policy'
import {attendanceExport} from '@/lib/mobile-attendance-export'
const payload=z.object({month:z.string().refine(validMonth),schoolId:z.union([z.string().uuid(),z.literal('')]),trainerIds:z.array(z.string().uuid()).max(500),format:z.enum(['xlsx','pdf'])}).strict()
export async function POST(req:NextRequest){
 const diagnostic=createApiDiagnostics('mobile-attendance-export'),headers=diagnostic.headers
 const error=(message:string,status:number)=>{diagnostic.failure(status);return NextResponse.json({error:message},{status,headers})}
 const token=req.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{20,8192})$/i)?.[1]
 if(!token)return error('Sign in first.',401)
 try{return await withMobileAuth(token,async()=>{
  const {profile}=await getAuthenticatedStaff()
  if(profile.role!=='admin')return error('Administrator access required.',403)
  const raw=await req.text();if(raw.length>25000)return error('Too many selected trainers.',400)
  let data:unknown;try{data=JSON.parse(raw)}catch{return error('Invalid report request.',400)}
  const parsed=payload.safeParse(data);if(!parsed.success)return error('Select a valid month and trainers.',400)
  const input=parsed.data
  const report=await getAttendanceMonth(input.month,input.schoolId)
  const bytes=await attendanceExport(report,input.trainerIds,input.format)
  if(!bytes)return error('No attendance records for this selection.',422)
  return new Response(bytes,{headers:{...headers,'Content-Type':input.format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/pdf','Content-Disposition':'attachment; filename="CYIENT-attendance-'+input.month+'.'+input.format+'"'}})
 })}catch(e){return e instanceof StaffAccessError?error(e.message,e.status):error('Unable to prepare the report. Try again.',500)}
}
