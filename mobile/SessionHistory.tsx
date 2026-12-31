import React,{useEffect,useState} from 'react'
import {Badge,Button,Card,Empty,ListRow,Notice,Row,Section,Skeleton,Stack,Text} from './ui'
import {dateLabel} from './WorkspaceUI'
type Request=<T>(action:string,params?:Record<string,string>,body?:unknown)=>Promise<T>
type Session={id:string;school_name:string;class_name:string;trainer_name:string;session_date:string;topic:string;duration_minutes:number;present_count:number;late_count:number;absent_count:number}
type Page={rows:Session[];count:number;pageSize:number}
export function SessionHistory({request,schoolId,admin=false}:{request:Request;schoolId?:string|null;admin?:boolean}){
 const [data,setData]=useState<Page|null>(null),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function load(p:number){setBusy(true);setError('');try{const r=await request<Page>('sessions',{...(schoolId?{schoolId}:{}),page:String(p)});setData(r);setPage(p)}catch(e){setError(e instanceof Error?e.message:'Unable to load sessions.')}finally{setBusy(false)}}
 useEffect(()=>{if(admin||schoolId)void load(0)},[schoolId,admin])
 if(!admin&&!schoolId)return null
 return <Stack gap={12}><Row><Text variant="h2" style={{flex:1}}>Completed sessions</Text><Button label="Refresh" compact secondary disabled={busy} onPress={()=>void load(page)}/></Row>{error&&<Notice message={error} tone="danger"/>}{busy&&!data?<Skeleton/>:data?.rows.length?<Card padding={0}>{data.rows.map((s,i)=><ListRow key={s.id} title={s.topic} subtitle={[dateLabel(s.session_date),s.class_name,admin?s.school_name:null,admin?s.trainer_name:null,'Present '+s.present_count+' · Late '+s.late_count+' · Absent '+s.absent_count].filter(Boolean).join(' · ')} icon="book-open-outline" detail={<Badge label={Number.isInteger(s.duration_minutes)&&s.duration_minutes>0?s.duration_minutes+' min':'Duration unavailable'} tone={s.duration_minutes>0?'success':'warning'}/>} last={i===data.rows.length-1}/>)}</Card>:data?<Empty title="No completed sessions" detail="Only saved sessions appear here."/>:null}{data&&data.count>data.pageSize&&<Row><Button label="Previous" secondary disabled={busy||page===0} onPress={()=>void load(page-1)}/><Text style={{flex:1,textAlign:'center'}}>{page+1} / {Math.ceil(data.count/data.pageSize)}</Text><Button label="Next" secondary disabled={busy||(page+1)*data.pageSize>=data.count} onPress={()=>void load(page+1)}/></Row>}</Stack>
}
