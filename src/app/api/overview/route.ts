import {createApiDiagnostics} from '@/lib/api-diagnostics'
import {connection} from 'next/server'
import {getOverviewData} from '@/actions/overview'
import {StaffAccessError} from '@/lib/server-supabase'
export async function GET(request:Request){
 await connection()
 const diagnostic=createApiDiagnostics('web-overview')
 const json=(body:unknown,status=200)=>{diagnostic.failure(status);return Response.json(body,{status,headers:diagnostic.headers})}
 try{
  const p=new URL(request.url).searchParams
  const data=await getOverviewData({range:{from:p.get('from')||'',to:p.get('to')||''},schoolId:p.get('school')||'',classId:p.get('class')||'',trainerId:p.get('trainer')||''})
  return json({success:true,data})
 }catch(e){
  if(e instanceof StaffAccessError)return json({success:false,error:e.message},e.status)
  return json({success:false,error:'Unable to load overview. Check your filters or retry.'},503)
 }
}
