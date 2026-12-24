// Isolated render/interaction harness. Never imported by App.tsx or the APK.
import React,{useState} from 'react'
import {registerRootComponent} from 'expo'
import {ScrollView,View} from 'react-native'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {DesignProvider,useDesign,Text,Stack,Button} from '../ui'
import {Dashboard,Header,BottomNav,SignInView,AttendanceScreen,SessionScreen,MoreHub,Settings,type Profile,type Role,type Route,type Overview,type Attendance,type Draft,type ClassRow} from '../WorkspaceUI'
import {ProfileScreen,RecoveryScreen} from '../Account'
import {RosterScreen} from '../Roster'
import type {RosterSource,RosterClass,RosterStudent} from '../roster'
import {AdminDirectoryScreen,AdminRecords} from '../Admin'
import {UpdateScreen} from '../Updates'
import {MobileIssues,MobileMore} from '../Operations'
import type {SupabaseClient} from '@supabase/supabase-js'
const q=new URLSearchParams(window.location.search),role=(q.get('role')||'admin') as Role,initial=(q.get('screen')||'Home') as Route|'Login'|'Recovery'
const profile:Profile={id:'sample-user',name:role==='admin'?'Riya Sharma':role==='trainer'?'Arjun Rao':'Sam Patel',role,schoolId:role==='trainer'?'sample-school':null}
const now=new Date().toISOString(),day=now.slice(0,10)
const overview:Overview={directory:{schools:24,trainers:32,students:1248,classes:72},learning:{sessions:86,minutes:2580,present:552,late:19,absent:31,rate:94.9},attendance:{rate:94.2,today:{expected:32,clockedIn:30,late:2,notClockedIn:2}},issues:{open:8,awaitingRepair:5,awaitingReview:3,resolved:21,reported:29},approvals:{leave:3,regularization:2,issues:4},trend:[2,5,4,9,7,3,6].map((sessions,i)=>({key:'2026-12-'+String(18+i).padStart(2,'0'),minutes:45*sessions,sessions,reported:1,resolved:1})),activity:[{key:'a',type:'session',title:'Introduction to sensors',school:'Sample Public School',detail:'Grade 7',date:now},{key:'b',type:'issue',title:'System OS',school:'Sample Academy',detail:'Reported',date:now}]}
const attendance:Attendance={day,school:{id:'sample-school',name:'Sample International School'},record:null,history:[23,22,21,20].map(d=>({id:String(d),attendance_date:'2026-12-'+d,check_in_time:'2026-12-'+d+'T03:58:00Z',check_out_time:'2026-12-'+d+'T11:05:00Z'}))}
const classes:ClassRow[]=[{id:'class-1',name:'Grade 7 · A'},{id:'class-2',name:'Grade 8 · A'},{id:'class-3',name:'Grade 9 · B'}]
const roster=[{student_id:'s1',student_name:'Sample Student A',roll_number:'1'},{student_id:'s2',student_name:'Sample Student B',roll_number:'2'},{student_id:'s3',student_name:'Sample Student C',roll_number:'3'}]
const sampleSchool={id:'sample-school',name:'Sample Public School',code:'SAMPLE',is_active:true}
const sampleClasses:RosterClass[]=classes.map((x,i)=>({...x,grade:String(7+i),section:i===2?'B':'A',is_active:true}))
let sampleStudents:RosterStudent[]=roster.map(s=>({id:s.student_id,full_name:s.student_name,roll_number:s.roll_number,is_active:true}))
const source:RosterSource={school:async()=>sampleSchool,classes:async()=>[...sampleClasses],students:async id=>id==='class-1'?[...sampleStudents]:[],saveClass:async(id,r)=>{sampleClasses.push({id,...r,is_active:true})},saveStudent:async(_,id,r,editing)=>{if(editing)sampleStudents=sampleStudents.map(x=>x.id===id?{...x,...r}:x);else sampleStudents.push({id,...r,is_active:true})}}
const noDb={} as SupabaseClient
let adminSchools=[{...sampleSchool,city:'Visakhapatnam',address:'Sample address',maps_url:'https://maps.google.com/?q=17.7,83.3',geofence_radius_meters:100,max_gps_accuracy_meters:100,deleted_at:null}]
let archiveSchools:typeof adminSchools=[]
let adminStaff=[{id:'sample-trainer',full_name:'Sample Trainer',phone:'9000000000',email:'sample@example.com',school_id:'sample-school',role:'trainer',is_active:true,deleted_at:null,has_login:true}]
let archivedStaff:typeof adminStaff=[]
async function adminRequest<T>(action:string,params?:Record<string,string>,body?:unknown):Promise<T>{
 const b=body as any
 if(action==='save_school'){
  const input=b.input,school={...input,id:input.id||'new-school',deleted_at:null}
  if(input.id)adminSchools=adminSchools.map(s=>s.id===input.id?school:s);else {adminSchools.push(school);adminStaff.push({id:'new-trainer',...input.trainer,school_id:school.id,role:'trainer',is_active:true,deleted_at:null,has_login:true})}
  return {success:true,temporaryPassword:input.id?undefined:'Preview-only-password'} as T
 }
 if(action==='directory')return {schools:adminSchools,archivedSchools:archiveSchools,staff:adminStaff,archivedStaff} as T
 if(action==='school_overview')return {school:adminSchools.find(s=>s.id===params?.schoolId),assignments:[{id:'history',started_on:'2026-01-01',ended_on:null,trainer:{full_name:'Sample Trainer'}}],metrics:{currentTrainers:1,formerTrainers:0,activeStudents:32,activeClasses:2,roboticsSessions:12,issues:1}} as T
 if(action==='attendance_options')return {schools:adminSchools,trainers:adminStaff} as T
 if(action==='attendance_page')return {records:[{id:'attendance',check_in_time:now,check_out_time:null,created_at:now,status:'present',trainer:adminStaff[0],school:adminSchools[0]}],pageSize:25,count:1} as T
 if(action==='roster_options')return {schools:adminSchools,classes:sampleClasses.map(c=>({...c,school_id:'sample-school',deleted_at:null})),total:3} as T
 if(action==='student_page')return {students:sampleStudents.map(s=>({...s,school:adminSchools[0],classroom:sampleClasses[0]})),pageSize:25,count:3} as T
 if(body)return {success:true} as T
 throw new Error('Preview route unavailable')
}
async function request<T>(action:string,params?:Record<string,string>,body?:unknown):Promise<T>{
 if(body)throw new Error('Sample preview: writes disabled.')
 const metric={students:180,classes:8,trainers:2,sessions:12,minutes:540,present:80,marks:88,open_issues:2,overdue_issues:0,low_stock:1,curriculum_total:15,curriculum_completed:9}
 const values:Record<string,unknown>={issues:{count:3,reports:[{id:'issue1',school_id:'sample-school',description:'A classroom computer does not start after the operating system update.',status:'reported',category:'system_issues',priority:'high',school:{name:'Sample Public School'}},{id:'issue2',school_id:'sample-school',description:'The robotics kit requires replacement components.',status:'inspected',category:'kits',priority:'normal',school:{name:'Sample Academy'}},{id:'issue3',school_id:'sample-school',description:'Projector maintenance completed.',status:'resolved',category:'equipment',priority:'normal',school:{name:'Sample Academy'}}]},schools:[{id:'sample-school',name:'Sample Public School',is_active:true,deleted_at:null}],school_summary:[{school_id:'sample-school',school_name:'Sample Public School',metrics:metric},{school_id:'sample-b',school_name:'Sample Academy',metrics:metric}],report_snapshots:{count:0,rows:[],pageSize:25},inbox:{count:1,rows:[{id:'sample',title:'New service request',kind:'issue',created_at:now,read_at:null}],pageSize:25},leave:{count:0,rows:[],pageSize:25},regularizations:{requests:[]},inventory:{count:0,rows:[],pageSize:25},assessments:{count:0,rows:[],pageSize:25},operation_classes:classes,operation_students:roster.map(s=>({id:s.student_id,full_name:s.student_name,roll_number:s.roll_number})),curriculum:{count:0,rows:[],pageSize:25}}
 return (values[action]||[]) as T
}
function Preview(){const {c}=useDesign(),[route,setRoute]=useState<Route|'Login'|'Recovery'>(initial),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[draft,setDraft]=useState<Draft|null>(q.get('draft')?{id:'sample',schoolId:'sample-school',classId:'class-1',date:day,duration:'45',topic:'Basic Electronics',remarks:'',roster,marks:{s1:'present'}}:null),[notice,setNotice]=useState('')
 const navigate=(r:Route)=>setRoute(r)
 return <SafeAreaView style={{flex:1,backgroundColor:c.bg}}>{route==='Recovery'?<ScrollView contentContainerStyle={{flexGrow:1,padding:24}}><RecoveryScreen open={()=>setNotice('Preview only')} back={()=>setRoute('Login')}/></ScrollView>:route==='Login'?<ScrollView contentContainerStyle={{flexGrow:1,paddingHorizontal:24,maxWidth:500,width:'100%',alignSelf:'center'}}><SignInView email={email} setEmail={setEmail} password={password} setPassword={setPassword} submit={()=>navigate('Home')} forgot={()=>setRoute('Recovery')} busy={false} notice={notice} dismiss={()=>setNotice('')}/></ScrollView>:<><Header profile={profile} route={route} onBack={()=>navigate('More')} navigate={navigate}/><ScrollView key={route} contentContainerStyle={{padding:17,paddingTop:19,paddingBottom:28,gap:14,width:'100%',maxWidth:720,alignSelf:'center'}}>{route==='Home'&&<Dashboard profile={profile} overview={overview} attendance={attendance} busy={false} punch={()=>navigate('Attendance')} navigate={navigate}/>}{role==='admin'&&['Schools','Trainers','Providers'].includes(route)&&<AdminDirectoryScreen key={route} screen={route as 'Schools'|'Trainers'|'Providers'} request={adminRequest}/>} {role==='admin'&&['AdminAttendance','AdminStudents'].includes(route)&&<AdminRecords key={route} kind={route==='AdminAttendance'?'attendance':'students'} request={adminRequest} download={async()=>true}/>} {route==='Updates'&&<UpdateScreen available={{version:'2.3.0',url:'https://github.com/atchyuth9668/CYIENT-CONNECT/releases',notes:'Sample update'}} check={()=>{}} checking={false} error='' checked/>} {route==='Attendance'&&<AttendanceScreen attendance={attendance} busy={false} punch={()=>setNotice('Preview only')} navigate={navigate}/>}{route==='Sessions'&&<SessionScreen classes={classes} draft={draft} busy={false} onManage={()=>navigate('Roster')} onStart={id=>setDraft({id:'sample',schoolId:'sample-school',classId:id,date:day,duration:'',topic:'',remarks:'',roster,marks:{}})} setDraft={setDraft} onSave={()=>setDraft(null)} onLocal={()=>{}} onCancel={()=>setDraft(null)}/>}{route==='More'&&<MoreHub profile={profile} navigate={navigate} openWebsite={()=>{}} signOut={()=>setRoute('Login')}/>}{route==='Settings'&&<Settings/>}{route==='Profile'&&<ProfileScreen profile={profile} email='sample@example.com' load={async()=>({full_name:profile.name,email:'sample@example.com',phone:null,date_of_birth:null,address:null,school:role==='trainer'?sampleSchool:null})} save={async()=>{}} navigate={navigate} signOut={()=>setRoute('Login')}/>} {route==='Roster'&&<RosterScreen source={source}/>} {route==='Issues'&&<MobileIssues profile={profile} db={noDb} request={request}/>}{!['Home','Attendance','Sessions','More','Settings','Issues','Profile','Roster','Trainers','Providers','AdminAttendance','AdminStudents','Updates'].includes(route)&&!(route==='Schools'&&role==='admin')&&<MobileMore screen={route} profile={profile} db={noDb} request={request} onSignOut={()=>setRoute('Login')}/>}</ScrollView><BottomNav role={role} route={route} navigate={navigate}/></>}</SafeAreaView>
}
function App(){return <SafeAreaProvider><DesignProvider initialMode={q.get('theme')==='dark'?'dark':'light'} persist={false}><Preview/></DesignProvider></SafeAreaProvider>}
registerRootComponent(App)
