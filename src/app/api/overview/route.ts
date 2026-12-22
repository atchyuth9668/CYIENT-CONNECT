import {connection} from 'next/server'
import {getOverviewData} from '@/actions/overview'
import {StaffAccessError} from '@/lib/server-supabase'
export async function GET(request:Request){
 await connection()
 const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
 try{
  const p=new URL(request.url).searchParams
  const data=await getOverviewData({range:{from:p.get('from')||'',to:p.get('to')||''},schoolId:p.get('school')||'',classId:p.get('class')||'',trainerId:p.get('trainer')||''})
  return json({success:true,data})
 }catch(e){
  if(e instanceof StaffAccessError)return json({success:false,error:e.message},e.status)
  console.error('Overview request failed:',e instanceof Error?e.message:'Unknown error')
  return json({success:false,error:'Unable to load overview. Check your filters or retry.'},503)
 }
}
