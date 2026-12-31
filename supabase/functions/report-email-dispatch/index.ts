// External report notifications are opt-in, generic and at-most-once per recipient/day.
// Configure only after validating a sending-domain-restricted Resend key.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST')return reply({error:'Method not allowed'},405)
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),secret=Deno.env.get('REPORT_EMAIL_DISPATCH_SECRET'),resend=Deno.env.get('RESEND_API_KEY'),from=Deno.env.get('REPORT_EMAIL_FROM')
 if(!url||!key||!secret||secret.length<32||!resend||!from)return reply({error:'Report email not configured'},503)
 if(req.headers.get('authorization')!=='Bearer '+key||req.headers.get('x-dispatch-secret')!==secret)return reply({error:'Not authorized'},403)
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data,error}=await db.rpc('claim_report_email',{batch_size:10})
 if(error)return reply({error:'Unable to claim report emails'},500)
 let accepted=0,failed=0,recordFailures=0
 for(const row of data as {delivery_id:string;email:string}[]){
  let providerId:string|null=null
  try{
   const result=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+resend,'Content-Type':'application/json','Idempotency-Key':'cyient-report/'+row.delivery_id},body:JSON.stringify({from,to:[row.email],subject:'CYIENT Connect | Reports available',text:'New scheduled reports are available in CYIENT Connect. Sign in to view reports within your authorized workspace: https://cyient-connect.vercel.app/dashboard/scheduled-reports'}),signal:AbortSignal.timeout(8000)})
   if(result.ok){const json=await result.json();if(typeof json.id==='string')providerId=json.id}
  }catch{/* Do not log recipient or API details. The authenticated inbox remains available. */}
  if(providerId)accepted++;else failed++
  const updated=await db.from('report_email_deliveries').update({status:providerId?'accepted':'failed',provider_id:providerId,completed_at:new Date().toISOString()}).eq('id',row.delivery_id).eq('status','claimed')
  if(updated.error)recordFailures++
 }
 return reply({accepted,failed,recordFailures},recordFailures?500:200)
})
