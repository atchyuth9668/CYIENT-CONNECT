// Deploy with verify_jwt=true. Require a valid gateway JWT plus a
// dedicated 256-bit dispatch secret. The service-role key stays inside the worker.
// No student, school, account or ticket details are put in a notification.
import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const response=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
Deno.serve(async req=>{
 if(req.method!=='POST')return response({error:'Method not allowed'},405)
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),secret=Deno.env.get('PUSH_DISPATCH_SECRET')
 if(!url||!key||!secret)return response({error:'Dispatch not configured'},503)
 const provided=req.headers.get('x-dispatch-secret')||''
 if(!/^[0-9a-f]{64}$/.test(secret)||!/^[0-9a-f]{64}$/.test(provided))return response({error:'Not authorized'},403)
 let mismatch=0
 for(let i=0;i<64;i++)mismatch|=secret.charCodeAt(i)^provided.charCodeAt(i)
 if(mismatch!==0)return response({error:'Not authorized'},403)
 const accessToken=Deno.env.get('EXPO_ACCESS_TOKEN')
 if(!accessToken)return response({error:'Expo access token not configured'},503)
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
 // Receipts report handoff to the device provider, not physical-device delivery.
 const cutoff=new Date(Date.now()-15*60000).toISOString()
 const pending=await db.from('push_delivery_log').select('notification_id,device_id,ticket_id,claimed_at').eq('status','accepted').is('receipt_status',null).not('ticket_id','is',null).lt('claimed_at',cutoff).order('claimed_at').limit(100)
 let receiptsChecked=0
 if(pending.error)return response({error:'Unable to inspect pending receipts'},500)
 if(pending.data?.length){
  try{const receiptResponse=await fetch('https://exp.host/--/api/v2/push/getReceipts',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify({ids:pending.data.map(r=>r.ticket_id)})})
   if(receiptResponse.ok){const payload=await receiptResponse.json();for(const row of pending.data){const receipt=payload.data?.[row.ticket_id],expired=Date.now()-Date.parse(row.claimed_at)>24*3600000;if(!receipt&&!expired)continue;const status=receipt?.status==='ok'?'provider_accepted':receipt?.status==='error'?'provider_failed':'expired';const updated=await db.from('push_delivery_log').update({receipt_status:status,receipt_checked_at:new Date().toISOString()}).eq('notification_id',row.notification_id).eq('device_id',row.device_id);if(!updated.error)receiptsChecked++;if(receipt?.details?.error==='DeviceNotRegistered')await db.from('push_devices').update({enabled:false}).eq('id',row.device_id)}}
  }catch{/* The next scheduled run will retry receipt lookup. */}
 }
 const {data,error}=await db.rpc('claim_push_notifications',{batch_size:100})
 if(error)return response({error:'Unable to claim work'},500)
 const rows=data as {notification_id:string;device_id:string;token:string;kind:string}[]
 if(!rows.length)return response({accepted:0,failed:0,receiptsChecked})
 let tickets:{status:string;id?:string;details?:{error?:string}}[]=[]
 // The claim is at-most-once to avoid duplicate notifications after an uncertain
 // request. Failed delivery still leaves a readable durable inbox event.
 try{
  const res=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+accessToken},body:JSON.stringify(rows.map(r=>({to:r.token,title:'CYIENT Connect',body:'You have a new workspace update.',data:{screen:'Inbox'},channelId:'workspace'})))})
  if(res.ok){const payload=await res.json();if(Array.isArray(payload.data))tickets=payload.data}
 }catch{/* Do not log tokens or payload. */}
 let accepted=0,failed=0
 for(let i=0;i<rows.length;i++){const row=rows[i],ticket=tickets[i],ok=ticket?.status==='ok'
  if(ok)accepted++;else failed++
  await db.from('push_delivery_log').update({status:ok?'accepted':'failed',ticket_id:ticket?.id||null}).eq('notification_id',row.notification_id).eq('device_id',row.device_id)
  if(ticket?.details?.error==='DeviceNotRegistered')await db.from('push_devices').update({enabled:false}).eq('id',row.device_id)
 }
 return response({accepted,failed,receiptsChecked})
})
