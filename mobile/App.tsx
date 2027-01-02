import {startProductionMonitoring} from './productionMonitoring'
import {RecoveryBoundary} from './RecoveryBoundary'
import {serverFailureMessage} from './recoveryDiagnostics'
import {monthShift} from './presentation.ts'
import type {AttendancePolicyMonth} from './attendanceDisplay.ts'
import {pushRoute,popRoute,routeFromLink,isRouteAvailable} from './navigation'
import {cleanupInstalledUpdates} from './installUpdate'
import {createEntitySource,profilePhoto,chooseProfilePhoto,removeProfilePhoto} from './entityProfiles'
import 'react-native-url-polyfill/auto'
import React,{useEffect,useMemo,useRef,useState} from 'react'
import {ActivityIndicator,Alert,AppState,BackHandler,ScrollView,RefreshControl,View,Linking,KeyboardAvoidingView,Platform} from 'react-native'
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context'
import {StatusBar} from 'expo-status-bar'
import * as SecureStore from 'expo-secure-store'
import * as Location from 'expo-location'
import * as Crypto from 'expo-crypto'
import * as Notifications from 'expo-notifications'
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import {AdminDirectoryScreen,AdminRecords} from './Admin'
import {saveReport,type ReportInput} from './reports'
import {UpdateScreen} from './Updates'
import {checkUpdate,type UpdateRelease} from './updates'
import {ProfileScreen,RecoveryScreen} from './Account'
import {RosterScreen} from './Roster'
import {accountDetails,saveAccountDetails,createRosterSource} from './roster'
import {saveDraft,readDraft,clearDraft} from './drafts'
import {sessionPayload,canRestoreSession} from './sessionSync'
import {readSessionOutbox,enqueueSession,syncSessionOutbox} from './sessionOutbox'
import {SESSION_QUEUE_LIMIT,type SessionJob} from './sessionOutboxCore'
import {Scorecards} from './Scorecards'
import {Approvals} from './Approvals'
import {Inventory} from './Inventory'
import {Progression} from './Progression'
import {SchoolAccess} from './SchoolAccess'
import {SessionHistory} from './SessionHistory'
import {MobileSummary} from './Expansion'
import {MobileIssues,MobileMore,disableDevice} from './Operations'
import {syncResolutions} from './resolutionQueue'
import {DesignProvider,Brand,Button,Card,Empty,Field,Icon,Notice,Row,Stack,Text,useDesign} from './ui'
import {AttendanceScreen,BottomNav,Dashboard,Header,MoreHub,SessionScreen,Settings,SignInView,roleRoutes,type Attendance,type Profile,type Overview,type ClassRow,type Draft,type Student,type Mark,type Route} from './WorkspaceUI'
import {createClient,type Session} from '@supabase/supabase-js'

startProductionMonitoring()

const url=process.env.EXPO_PUBLIC_SUPABASE_URL!,key=process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!,apiUrl=process.env.EXPO_PUBLIC_API_URL!
const ready=!!(url&&key&&apiUrl)
const personalPilot=process.env.EXPO_PUBLIC_CYIENT_ANDROID_PILOT==='1'
const managementUrl=ready?new URL('/login',apiUrl).toString():''
const db=createClient(url||'https://invalid.supabase.co',key||'missing',{auth:{storage:{getItem:SecureStore.getItemAsync,setItem:SecureStore.setItemAsync,removeItem:SecureStore.deleteItemAsync},persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})
async function request<T>(action:string,params:Record<string,string>={},body?:unknown,admin=false,expectedUser?:string):Promise<T>{
 const {data:{session}}=await db.auth.getSession()
 if(!session||expectedUser&&session.user.id!==expectedUser)throw new Error('Sign in with the original account.')
 const query=new URLSearchParams({action,...params})
 const controller=new AbortController()
 const timeout=setTimeout(()=>controller.abort(),25000)
 try{
  const r=await fetch(apiUrl+(admin?'/admin':'')+'?'+query.toString(),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:controller.signal})
  if(!r.headers.get('content-type')?.includes('application/json'))throw new Error(serverFailureMessage(r.status,r.headers.get('x-request-id'),'Server response unavailable. Try again later.'))
  const data=await r.json()
  if(!r.ok)throw new Error(r.status>=500?serverFailureMessage(r.status,r.headers.get('x-request-id'),'Request could not be completed. Please retry.'):data.error||'Request failed.')
  return data as T
 }catch(e){if(controller.signal.aborted||e instanceof TypeError)throw new Error(body?'Connection interrupted. Check the record before retrying.':'Unable to connect. Check your internet connection.');throw e}finally{clearTimeout(timeout)}
}
const SYNC_TASK='cyient.pending-work'
async function confirmAccount(userId:string){const {data:{session}}=await db.auth.getSession();if(session?.user.id!==userId)throw new Error('Sign in with the original account.')}
async function syncSessionJobs(owner:string,authUser:string,max?:number){return syncSessionOutbox(owner,authUser,()=>confirmAccount(authUser),job=>request<{success:boolean;id?:string;error?:string}>('save_session',{},job.payload,false,authUser),max)}
async function syncIssueJobs(owner:string,authUser:string,max?:number){return syncResolutions(owner,authUser,db,(job,photos)=>job.report?request<{success:boolean;error?:string}>('report_issue',{}, {action:'report_issue',schoolId:job.schoolId,category:job.report.category,description:job.report.description,photos,requestId:job.issueId},false,authUser):request<{success:boolean;error?:string}>('transition_issue',{}, {action:'transition_issue',issueId:job.issueId,status:'resolved',photos},false,authUser),max)}
// The OS chooses when to run this task. It is not a guaranteed timer. No GPS
// punches, new session starts, or credential bypass are permitted headlessly.
TaskManager.defineTask(SYNC_TASK,async()=>{
 try{
  if(!ready||AppState.currentState==='active')return BackgroundTask.BackgroundTaskResult.Success
  const {data:{session}}=await db.auth.getSession();if(!session)return BackgroundTask.BackgroundTaskResult.Success
  const authUser=session.user.id,profile=await request<Profile>('profile',{},undefined,false,authUser)
  if(profile.role==='trainer')await syncSessionJobs(profile.id,authUser,2)
  if(['trainer','admin','service_provider'].includes(profile.role))await syncIssueJobs(profile.id,authUser,2)
  return BackgroundTask.BackgroundTaskResult.Success
 }catch{return BackgroundTask.BackgroundTaskResult.Failed}
})
async function setBackgroundSync(enabled:boolean){if(Platform.OS==='web')return;const registered=await TaskManager.isTaskRegisteredAsync(SYNC_TASK);if(enabled&&!registered&&await BackgroundTask.getStatusAsync()===BackgroundTask.BackgroundTaskStatus.Available)await BackgroundTask.registerTaskAsync(SYNC_TASK,{minimumInterval:15});else if(!enabled&&registered)await BackgroundTask.unregisterTaskAsync(SYNC_TASK)}
const adminRequest=<T,>(action:string,params?:Record<string,string>,body?:unknown)=>request<T>(action,params,body,true)
async function downloadReport(input:ReportInput){const {data:{session}}=await db.auth.getSession();if(!session)throw new Error('Sign in first.');return saveReport(apiUrl,session.access_token,input)}
const errorMessage=(e:unknown)=>e instanceof Error?e.message:'Something went wrong.'
export default function App(){return <SafeAreaProvider><DesignProvider><RecoveryBoundary><Workspace/></RecoveryBoundary></DesignProvider></SafeAreaProvider>}
function Workspace(){
 const {c}=useDesign()
 const resolutionSync=useRef(false),profileAuth=useRef<string|null>(null),sessionSyncing=useRef(false)
 const [queuedSessions,setQueuedSessions]=useState<SessionJob[]>([])
 const history=useRef<Route[]>([]),pendingLink=useRef<string|null>(null)
 const [linkRevision,bumpLink]=useState(0)
 const contentScroll=useRef<React.ComponentRef<typeof ScrollView>>(null)
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[profile,setProfile]=useState<Profile|null>(null),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[notice,setNotice]=useState(''),[noticeTone,setNoticeTone]=useState<'success'|'danger'|'warning'>('warning'),[busy,setBusy]=useState(false),[authMode,setAuthMode]=useState<'mfa'|'password'|null>(null),[factorId,setFactorId]=useState(''),[code,setCode]=useState(''),[newPassword,setNewPassword]=useState('')
 const [availableUpdate,setAvailableUpdate]=useState<UpdateRelease|null>(null),[checkingUpdate,setCheckingUpdate]=useState(false),[updateError,setUpdateError]=useState(''),[updateChecked,setUpdateChecked]=useState(false),[dismissedUpdate,setDismissedUpdate]=useState('')
 async function checkForUpdate(){setCheckingUpdate(true);setUpdateError('');try{setAvailableUpdate(await checkUpdate());setUpdateChecked(true)}catch(e){setUpdateError('Unable to check for updates. Check your connection and try again.')}finally{setCheckingUpdate(false)}}
 useEffect(()=>{if(Platform.OS==='android'){void cleanupInstalledUpdates();void checkForUpdate()}},[])
 const [recovery,setRecovery]=useState(false),[confirmNewPassword,setConfirmNewPassword]=useState('')
 const entitySource=useMemo(()=>createEntitySource(db),[])
 const rosterSource=useMemo(()=>profile?.role==='trainer'&&profile.schoolId?createRosterSource(db,profile.schoolId):null,[profile?.id,profile?.schoolId,profile?.role])
 const [authRevision,setAuthRevision]=useState(0),[route,setRoute]=useState<Route>('Home'),[routeRefresh,setRouteRefresh]=useState(0),[attendance,setAttendance]=useState<Attendance|null>(null),[overview,setOverview]=useState<Overview|null>(null),[classes,setClasses]=useState<ClassRow[]>([]),[draft,setDraft]=useState<Draft|null>(null)
 const draftWrites=useRef<Promise<void>>(Promise.resolve()),activeDraft=useRef<Draft|null>(null),sessionAction=useRef(false),finishedDrafts=useRef(new Set<string>())
 activeDraft.current=draft
 function checkpoint(user:string,value:Draft){const task=draftWrites.current.catch(()=>{}).then(()=>saveDraft(user,value));draftWrites.current=task;return task}
 async function eraseCheckpoint(user:string){await draftWrites.current.catch(()=>{});await clearDraft(user)}
 useEffect(()=>{if(!draft||!profile||draft.pendingSync)return;const timer=setTimeout(()=>{if(activeDraft.current===draft&&!sessionAction.current)void checkpoint(profile.id,draft).catch(()=>notify('Draft could not be saved locally. Keep the app open and retry.','warning'))},700);return()=>clearTimeout(timer)},[draft,profile?.id])
 useEffect(()=>{if(!draft||!profile)return;const sub=AppState.addEventListener('change',state=>{if(state!=='active'&&!sessionAction.current&&activeDraft.current?.id===draft.id)void checkpoint(profile.id,activeDraft.current).catch(()=>{})});return()=>sub.remove()},[draft,profile?.id])
 const notify=(message:string,tone:'success'|'danger'|'warning'='success')=>{setNotice(message);setNoticeTone(tone)}
 useEffect(()=>{void db.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false)}).catch(()=>{notify('Could not restore your session. Sign in again.','danger');setLoading(false)});const {data:{subscription}}=db.auth.onAuthStateChange((_event,s)=>{setSession(s)});if(AppState.currentState==='active')db.auth.startAutoRefresh();const state=AppState.addEventListener('change',s=>{if(s==='active')db.auth.startAutoRefresh();else db.auth.stopAutoRefresh()});return()=>{subscription.unsubscribe();state.remove();db.auth.stopAutoRefresh()}},[])
 async function run(work:()=>Promise<void>){setBusy(true);setNotice('');try{await work()}catch(e){notify(errorMessage(e),'danger')}finally{setBusy(false)}}
 useEffect(()=>{let live=true;async function load(){profileAuth.current=null;setProfile(null);setAuthMode(null);setDraft(null);setQueuedSessions([]);setAttendance(null);setOverview(null);setClasses([]);history.current=[];setRoute('Home');if(!session)return;try{const {data,error}=await db.auth.mfa.getAuthenticatorAssuranceLevel();if(error)throw error;if(data.nextLevel==='aal2'&&data.currentLevel!=='aal2'){const {data:f,error:e}=await db.auth.mfa.listFactors();if(e)throw e;const factor=f.totp.find(x=>x.status==='verified');if(!factor)throw new Error('Complete verification in the web app.');if(live){setFactorId(factor.id);setAuthMode('mfa')}return}const {data:{user},error:u}=await db.auth.getUser();if(u)throw u;if(user?.app_metadata.cyient_must_change_password===true){if(live)setAuthMode('password');return}const p=await request<Profile>('profile',{},undefined,false,session.user.id);if(live){profileAuth.current=session.user.id;setProfile(p)}}catch(e){if(live)notify(errorMessage(e),'danger')}}void load();return()=>{live=false}},[session?.user.id,authRevision])
 useEffect(()=>{
  if(!profile||!session||profileAuth.current!==session.user.id||!['admin','service_provider','trainer'].includes(profile.role)||route==='Issues')return
  const owner=profile.id,authUser=session.user.id;let active=true
  async function retry(){if(!active||resolutionSync.current||profileAuth.current!==authUser||AppState.currentState!=='active')return;resolutionSync.current=true;try{const result=await syncResolutions(owner,authUser,db,(job,photos)=>job.report?request<{success:boolean;error?:string}>('report_issue',{}, {action:'report_issue',schoolId:job.schoolId,category:job.report.category,description:job.report.description,photos,requestId:job.issueId},false,authUser):request<{success:boolean;error?:string}>('transition_issue',{}, {action:'transition_issue',issueId:job.issueId,status:'resolved',photos},false,authUser));if(active&&result.synced)notify(result.synced+' issue update(s) synchronized.')}catch{/* Queue retained. Issue register shows retry details. */}finally{resolutionSync.current=false}}
  void retry();const subscription=AppState.addEventListener('change',state=>{if(state==='active')void retry()});const timer=setInterval(()=>void retry(),30000)
  return()=>{active=false;subscription.remove();clearInterval(timer)}
 },[profile?.id,session?.user.id,route])
 useEffect(()=>{void setBackgroundSync(!!profile&&!!session&&profileAuth.current===session.user.id&&['trainer','admin','service_provider'].includes(profile.role)).catch(()=>{})},[profile?.id,session?.user.id])
 async function retrySessions(){if(!profile||profile.role!=='trainer'||!session||profileAuth.current!==session.user.id||sessionSyncing.current)return;const owner=profile.id,authUser=session.user.id;sessionSyncing.current=true;try{const result=await syncSessionJobs(owner,authUser);if(profileAuth.current===authUser){setQueuedSessions(result.queue);if(result.synced){notify(result.synced+' session(s) synchronized.');setRouteRefresh(n=>n+1);void request<Overview>('overview',{},undefined,false,authUser).then(setOverview).catch(()=>{})}}}catch(e){if(profileAuth.current===authUser)notify(errorMessage(e),'warning')}finally{sessionSyncing.current=false}}
 useEffect(()=>{if(profile?.role!=='trainer'||!session||profileAuth.current!==session.user.id)return;let live=true;const owner=profile.id,authUser=session.user.id;void readSessionOutbox(owner,authUser).then(async queue=>{if(!live)return;const saved=await readDraft<Draft>(owner);if(saved&&queue.some(x=>x.payload.input.id===saved.id)){await eraseCheckpoint(owner);if(live){finishedDrafts.current.add(saved.id);activeDraft.current=null;setDraft(current=>current?.id===saved.id?null:current)}}if(live){setQueuedSessions(queue);void retrySessions()}}).catch(e=>{if(live)notify(errorMessage(e),'warning')});const sub=AppState.addEventListener('change',state=>{if(state==='active')void retrySessions()});const timer=setInterval(()=>{if(AppState.currentState==='active')void retrySessions()},30000);return()=>{live=false;sub.remove();clearInterval(timer)}},[profile?.id,session?.user.id])
 async function loadAttendance(){const data=await request<Attendance>('attendance');const current=data.day.slice(0,7),months=[...new Set([current,monthShift(current,-1)])];const results=await Promise.allSettled(months.map(month=>request<AttendancePolicyMonth>('regularizations',{month})));const loaded=results.flatMap((r,i)=>r.status==='fulfilled'?[{month:months[i],data:r.value}]:[]);setAttendance({...data,policyMonths:loaded.map(x=>x.month),policyRows:loaded.flatMap(x=>x.data.rows),policyStart:loaded[0]?.data.policy_start});if(!loaded.some(x=>x.month===current))notify('Attendance statuses could not be loaded. Refresh to retry.','warning')}
 async function loadAttendanceMonth(month:string){if(attendance?.policyMonths?.includes(month))return;try{const data=await request<AttendancePolicyMonth>('regularizations',{month});setAttendance(a=>a?{...a,policyMonths:[...new Set([...(a.policyMonths||[]),month])],policyRows:[...(a.policyRows||[]).filter(r=>!r.attendance_date.startsWith(month)),...data.rows],policyStart:data.policy_start}:a)}catch(e){notify(errorMessage(e),'warning')}}
 async function refreshPhoto(id:string){const photo=await profilePhoto(db,id).catch(()=>null);setProfile(p=>p?.id===id?{...p,photo}:p)}
 useEffect(()=>{if(!profile)return;const id=profile.id;void refreshPhoto(id);const timer=setInterval(()=>{if(AppState.currentState==='active')void refreshPhoto(id)},240000);const sub=AppState.addEventListener('change',state=>{if(state==='active')void refreshPhoto(id)});return()=>{clearInterval(timer);sub.remove()}},[profile?.id])
 async function fetchRoute(next:Route,refresh=false){
  if(!profile)return
  await run(async()=>{
   if(next==='Attendance')await loadAttendance()
   if(next==='Home'&&!['school_coordinator','regional_manager'].includes(profile.role)){
    const tasks:Promise<void>[]=[request<Overview>('overview').then(setOverview)]
    if(profile.role==='trainer')tasks.push(loadAttendance())
    const results=await Promise.allSettled(tasks);const rejected=results.find(x=>x.status==='rejected');if(rejected&&rejected.status==='rejected')throw rejected.reason
   }
   if(next==='Sessions'&&profile.schoolId){
    if(!draft){const saved=await readDraft<Draft>(profile.id);if(saved&&canRestoreSession(saved,profile.schoolId)&&!finishedDrafts.current.has(saved.id)){setDraft(saved);notify(saved.pendingSync?'Session awaiting synchronization. Retry when connected.':'Local draft restored. Not yet submitted.','warning')}}
    if(rosterSource)setClasses((await rosterSource.classes()).filter(x=>x.is_active));else {const r=await request<{classes:ClassRow[]}>('classes',{schoolId:profile.schoolId});setClasses(r.classes)}
   }
   if(refresh)setRouteRefresh(r=>r+1)
  })
 }
 function navigate(next:Route){if(!profile||!isRouteAvailable(profile.role,next,profile.phase2)||next===route)return;if(draft&&!draft.pendingSync&&next!=='Sessions'){Alert.alert('Session in progress','Save or cancel the session before leaving.');return}history.current=pushRoute(history.current,route,next,profile.role);setNotice('');setRoute(next);void fetchRoute(next)}
 function back(){if(!profile||route==='Home'&&!history.current.length)return false;if(draft&&!draft.pendingSync&&route==='Sessions'){Alert.alert('Session in progress','Save or cancel the session before leaving.');return true}const previous=popRoute(history.current.filter(r=>isRouteAvailable(profile.role,r,profile.phase2)),profile.role);history.current=previous.history;setNotice('');setRoute(previous.route);void fetchRoute(previous.route);return true}
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>profile?back():recovery?(setRecovery(false),true):false);return()=>sub.remove()},[route,profile,draft,recovery])
 useEffect(()=>{if(profile)void fetchRoute('Home')},[profile?.id])
 useEffect(()=>{if(profile?.role!=='trainer')return;let live=true;void readDraft<Draft>(profile.id).then(saved=>{if(live&&saved?.pendingSync&&canRestoreSession(saved,profile.schoolId)&&!finishedDrafts.current.has(saved.id))setDraft(current=>current||saved)}).catch(()=>{if(live)notify('Local session storage could not be read. Open Sessions to retry.','warning')});return()=>{live=false}},[profile?.id,profile?.schoolId])
 useEffect(()=>{let live=true;const received=(response:Notifications.NotificationResponse|null)=>{if(!live||response?.notification.request.content.data?.screen!=='Inbox')return;pendingLink.current='cyientconnect://screen/Inbox';bumpLink(n=>n+1);void Notifications.clearLastNotificationResponseAsync().catch(()=>{})};void Notifications.getLastNotificationResponseAsync().then(received).catch(()=>{});const sub=Notifications.addNotificationResponseReceivedListener(received);return()=>{live=false;sub.remove()}},[])
 useEffect(()=>{let live=true;void Linking.getInitialURL().then(url=>{if(live&&url){pendingLink.current=url;bumpLink(n=>n+1)}});return()=>{live=false}},[])
 useEffect(()=>{if(!profile)return;const open=(url:string)=>{const next=routeFromLink(url,profile.role);if(next)navigate(next)};if(pendingLink.current){const url=pendingLink.current;pendingLink.current=null;open(url)}const sub=Linking.addEventListener('url',e=>{open(e.url)});return()=>sub.remove()},[profile?.id,profile?.role,route,draft,linkRevision])
 async function login(){if(busy||!email.trim()||!password)return;await run(async()=>{const {error}=await db.auth.signInWithPassword({email:email.trim().toLowerCase(),password});if(error)throw error;setPassword('')})}
 async function verify(){await run(async()=>{const {error}=await db.auth.mfa.challengeAndVerify({factorId,code});if(error)throw error;setCode('');setAuthRevision(n=>n+1)})}
 async function firstPassword(){await run(async()=>{if(newPassword.length<10||newPassword.length>72||newPassword!==confirmNewPassword)throw new Error('Use 10–72 characters and confirm your password.');const {data,error}=await db.functions.invoke('trainer-accounts',{body:{action:'change_password',password:newPassword}});if(error||!data?.success)throw new Error('Password change failed. Check your temporary credential or contact the administrator.');setNewPassword('');setConfirmNewPassword('');await finishLogout('Password changed. Sign in again.')})}
 async function finishLogout(message:string){await setBackgroundSync(false).catch(()=>{});if(profile)await disableDevice(db,request,profile).catch(()=>{});const {error}=await db.auth.signOut({scope:'local'});if(error)throw error;setSession(null);setProfile(null);setPassword('');setRecovery(false);notify(message)}
 function signOut(){if(sessionAction.current){notify('Wait for synchronization to finish.','warning');return}if(draft&&!draft.pendingSync){Alert.alert('Session in progress','Save or cancel the session before logging out.');return}Alert.alert('Log out?','You can sign in again with your work account.',[{text:'Cancel',style:'cancel'},{text:'Log out',style:'destructive',onPress:()=>void run(()=>finishLogout('Logged out successfully.'))}])}
 async function punch(){await run(async()=>{if(!attendance?.school)throw new Error('No school assigned.');if(attendance.record?.check_out_time)return;const action=attendance.record?.check_in_time?'clock_out':'clock_in';const permission=await Location.requestForegroundPermissionsAsync();if(!permission.granted)throw new Error('Location permission is required. Enable it in your phone settings.');const p=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});const {latitude,longitude,accuracy}=p.coords;if(accuracy===null)throw new Error('GPS accuracy unavailable. Try again.');const result=await request<{success:boolean;code?:string;error?:string}>(action,{}, {action,schoolId:attendance.school.id,position:{latitude,longitude,accuracy,capturedAt:p.timestamp,mocked:p.mocked||false}});if(!result.success)throw new Error(result.error||(({outside_region:'You are outside the school region. Move within the school premises and try again.',inaccurate_location:'GPS accuracy is too low. Move to an open area and try again.',unconfirmed:'Attendance was not confirmed. Refresh before retrying.'} as Record<string,string>)[result.code||'']||'Attendance was not recorded.'));await loadAttendance();notify(action==='clock_in'?'Checked in successfully.':'Checked out successfully.')})}
 async function startSession(classId:string){if(!profile?.schoolId||busy||sessionAction.current)return;sessionAction.current=true;const schoolId=profile.schoolId;try{await run(async()=>{if(!session)throw new Error('Sign in again.');if((await readSessionOutbox(profile.id,session.user.id)).length>=SESSION_QUEUE_LIMIT)throw new Error('Synchronize pending sessions before starting another.');const existing=await readDraft<Draft>(profile.id);if(existing&&!finishedDrafts.current.has(existing.id)){if(existing.schoolId===schoolId){setDraft(existing);notify('Previous session restored.','warning');return}throw new Error('An unsynchronized session belongs to a previous school. Contact your administrator before starting a new session.')}const roster=await request<Student[]>('roster',{schoolId,classId});if(!roster.length)throw new Error('Add students in Classes & students before starting a session.');const id=Crypto.randomUUID();const result=await request<{success:boolean;error?:string;date:string}>('begin_session',{}, {action:'begin_session',schoolId,id});if(!result.success)throw new Error(result.error);const created:Draft={id,schoolId,classId,date:result.date,duration:'',topic:'',remarks:'',roster,marks:{}};setDraft(created);await checkpoint(profile.id,created)})}finally{sessionAction.current=false}}
 async function save(){if(!draft||!profile||sessionAction.current||!session)return;sessionAction.current=true;const d=draft,user=profile.id,authUser=session.user.id;try{await run(async()=>{
  const payload=sessionPayload(d),pending={...d,pendingSync:true}
  await checkpoint(user,pending);activeDraft.current=pending;setDraft(pending)
  const queue=await enqueueSession(user,authUser,{payload,queuedAt:new Date().toISOString()});setQueuedSessions(queue)
  // The worker skips jobs whose active edit checkpoint remains. Only clear it
  // after durable enqueue; a crash between writes is reconciled on next login.
  await eraseCheckpoint(user);finishedDrafts.current.add(d.id);activeDraft.current=null;setDraft(null)
  notify('Session queued securely.','warning');void retrySessions()
 })}finally{sessionAction.current=false}}
 useEffect(()=>{if(!draft?.pendingSync||!profile)return;const sub=AppState.addEventListener('change',state=>{if(state==='active'&&!sessionAction.current)void save()});return()=>sub.remove()},[draft,profile?.id,session?.user.id])

 async function cancel(){if(!draft||draft.pendingSync||sessionAction.current)return;sessionAction.current=true;const d=draft;try{await run(async()=>{const result=await request<{success:boolean;error?:string}>('cancel_session',{}, {action:'cancel_session',schoolId:d.schoolId,id:d.id});if(!result.success)throw new Error(result.error);finishedDrafts.current.add(d.id);activeDraft.current=null;setDraft(null);const cleared=profile?await eraseCheckpoint(profile.id).then(()=>true).catch(()=>false):true;setOverview(await request<Overview>('overview').catch(()=>null));notify(cleared?'Session cancelled. No session was recorded.':'Session cancelled on the server, but local draft cleanup failed.',cleared?'success':'warning')})}finally{sessionAction.current=false}}
 const website=(path='/login')=>{if(ready)void Linking.openURL(new URL(path,apiUrl).toString()).catch(()=>notify('Unable to open website.','danger'))}
 const oversight=profile?.role==='school_coordinator'||profile?.role==='regional_manager'
 const authContent=!ready?<Empty title="App configuration unavailable" detail="Contact your administrator."/>:loading?<Stack style={{alignItems:'center',justifyContent:'center',flexGrow:1}} gap={20}><Brand size={76}/><ActivityIndicator color={c.primary}/></Stack>:!session?recovery?<RecoveryScreen open={()=>website('/forgot-password')} back={()=>setRecovery(false)}/>:<SignInView email={email} password={password} setEmail={setEmail} setPassword={setPassword} submit={()=>void login()} forgot={()=>{setNotice('');setRecovery(true)}} busy={busy} notice={notice} noticeTone={noticeTone} dismiss={()=>setNotice('')}/>:authMode?<Stack gap={20} style={{flexGrow:1,justifyContent:'center'}}><Brand size={56}/><Icon name={authMode==='mfa'?'shield-lock-outline':'lock-reset'} size={32}/><Text variant="hero">{authMode==='mfa'?'Verify your identity':'Set your password'}</Text><Text color={c.muted}>{authMode==='mfa'?'Enter the six-digit code from your authenticator.':'Choose a new password with at least 10 characters.'}</Text>{authMode==='mfa'?<Field label="Authenticator code" value={code} onChange={v=>setCode(v.replace(/\D/g,'').slice(0,6))} keyboardType="number-pad" maxLength={6}/>:<><Field label="New password" value={newPassword} onChange={setNewPassword} secure autoComplete="new-password" maxLength={72}/><Field label="Confirm password" value={confirmNewPassword} onChange={setConfirmNewPassword} secure autoComplete="new-password" maxLength={72}/></>}{notice&&<Notice message={notice} tone={noticeTone}/>}<Button label={authMode==='mfa'?'Verify':'Change password'} loading={busy} disabled={authMode==='mfa'?code.length!==6:(newPassword.length<10||newPassword!==confirmNewPassword)} onPress={()=>void(authMode==='mfa'?verify():firstPassword())}/><Button label="Back to sign in" secondary onPress={signOut}/></Stack>:<Stack style={{flexGrow:1,justifyContent:'center'}} gap={20}>{notice?<><Empty icon="cloud-off-outline" title="Unable to open workspace" detail={notice}/><Button label="Retry" onPress={()=>{setNotice('');setAuthRevision(n=>n+1)}}/><Button label="Sign out" secondary onPress={signOut}/></>:<Stack style={{alignItems:'center'}} gap={18}><Brand size={64}/><ActivityIndicator color={c.primary}/><Text color={c.muted}>Opening workspace…</Text></Stack>}</Stack>
 return <SafeAreaView edges={['top','left','right','bottom']} style={{flex:1,backgroundColor:profile?c.surface:c.bg}}><StatusBar style={c.dark?'light':'dark'}/><KeyboardAvoidingView style={{flex:1,backgroundColor:c.bg}} behavior={Platform.OS==='ios'?'padding':undefined}>
 {!profile?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{flexGrow:1,paddingHorizontal:24,maxWidth:500,width:'100%',alignSelf:'center'}}>{authContent}</ScrollView>:<><Header profile={profile} route={route} onBack={back} navigate={navigate}/><ScrollView ref={contentScroll} key={route} keyboardShouldPersistTaps="handled" refreshControl={['Home','Attendance','Sessions'].includes(route)&&!draft?<RefreshControl refreshing={busy} tintColor={c.primary} colors={[c.primary]} onRefresh={()=>void fetchRoute(route,true)}/>:undefined} contentContainerStyle={{padding:17,paddingTop:19,paddingBottom:28,gap:14,width:'100%',maxWidth:720,alignSelf:'center'}}>
 {notice&&<Notice message={notice} tone={noticeTone} dismiss={()=>setNotice('')}/>}
 {route==='Home'&&availableUpdate&&dismissedUpdate!==availableUpdate.version&&<Card><Row><Icon name="update"/><Text weight="600" style={{flex:1}}>Update {availableUpdate.version} available</Text></Row><Button label="View update" icon="download" secondary onPress={()=>navigate('Updates')}/><Button label="Later" variant="text" compact onPress={()=>setDismissedUpdate(availableUpdate.version)}/></Card>}
 {route==='Home'&&<Dashboard profile={profile} overview={overview} attendance={attendance} busy={busy} punch={()=>void punch()} navigate={navigate} oversight={oversight?<MobileSummary key={routeRefresh} request={request} compact/>:undefined}/>}
 {route==='Attendance'&&<AttendanceScreen attendance={attendance} busy={busy} punch={()=>void punch()} navigate={navigate} loadMonth={month=>void loadAttendanceMonth(month)}/>}
 {profile.role==='trainer'&&queuedSessions.length>0&&(route==='Sessions'||route==='Home')&&<Card><Text variant="h3">Pending sessions ({queuedSessions.length})</Text>{queuedSessions.map(job=><Stack key={job.payload.input.id} gap={4}><Text>{job.payload.input.topic} · {job.payload.input.date}</Text>{job.lastError&&<Text variant="small" color={c.muted}>{job.lastError}</Text>}</Stack>)}<Button label="Retry pending sessions" icon="refresh" secondary onPress={()=>void retrySessions()}/></Card>}
 {draft?.pendingSync&&route!=='Sessions'&&<Card><Notice message="Session awaiting synchronization." tone="warning"/><Button label="View pending session" icon="refresh" onPress={()=>navigate('Sessions')} secondary/></Card>}
 {route==='Sessions'&&profile.role==='trainer'&&<SessionScreen classes={classes} draft={draft} busy={busy} onStart={id=>void startSession(id)} onManage={()=>navigate('Roster')} setDraft={setDraft} onSave={()=>void save()} onLocal={()=>void run(async()=>{if(profile&&draft){await checkpoint(profile.id,draft);notify('Draft saved on this device. Not yet submitted.','warning')}})} onCancel={()=>Alert.alert('Cancel session?','Unsaved marks will be lost.',[{text:'Keep editing'},{text:'Cancel session',style:'destructive',onPress:()=>void cancel()}])}/>}
 {route==='Issues'&&session&&profileAuth.current===session.user.id&&<MobileIssues key={profile.id} profile={profile} db={db} authUser={session.user.id} request={(action,params,body)=>request(action,params,body,false,session.user.id)}/>}
 {route==='Sessions'&&!draft&&<SessionHistory key={routeRefresh} request={request} schoolId={profile.schoolId} admin={profile.role==='admin'} onCorrected={()=>{void request<Overview>('overview').then(setOverview).catch(()=>{})}}/>}
 {route==='Scorecards'&&isRouteAvailable(profile.role,'Scorecards',profile.phase2)&&<Scorecards request={request}/>}
 {route==='Approvals'&&isRouteAvailable(profile.role,'Approvals',profile.phase2)&&<Approvals request={request}/>}
 {route==='Inventory'&&<Inventory request={request} profile={profile}/>}
 {route==='Progression'&&profile.role==='admin'&&<Progression request={request}/>}
 {route==='SchoolAccess'&&profile.role==='admin'&&<SchoolAccess request={request} capabilities={profile.phase2}/>}
 {route==='More'&&<MoreHub profile={profile} navigate={navigate} openWebsite={()=>website()} signOut={signOut}/>}
 {route==='Settings'&&<Settings/>}
 {route==='Updates'&&<UpdateScreen available={availableUpdate} check={()=>void checkForUpdate()} checking={checkingUpdate} error={updateError} checked={updateChecked}/>}
 {profile.role==='admin'&&['Schools','Trainers','Providers'].includes(route)&&<AdminDirectoryScreen key={route} screen={route as 'Schools'|'Trainers'|'Providers'} request={adminRequest} entitySource={entitySource} scrollTop={()=>contentScroll.current?.scrollTo({y:0,animated:true})}/>}
 {profile.role==='admin'&&['AdminAttendance','AdminStudents'].includes(route)&&<AdminRecords key={route} kind={route==='AdminAttendance'?'attendance':'students'} request={adminRequest} download={downloadReport} entitySource={entitySource} scrollTop={()=>contentScroll.current?.scrollTo({y:0,animated:true})}/>}

 {route==='Profile'&&<ProfileScreen profile={profile} email={session?.user.email||''} load={async()=>{const [details,photo]=await Promise.all([accountDetails(db,profile.id,session!.user.id),profilePhoto(db,profile.id)]);return {...details,photo}}} choosePhoto={async source=>{const ok=await chooseProfilePhoto(db,profile.id,source);if(ok)await refreshPhoto(profile.id);return ok}} removePhoto={async()=>{const ok=await removeProfilePhoto(db,profile.id);if(ok)setProfile(p=>p?.id===profile.id?{...p,photo:null}:p);return ok}} save={async input=>{const name=await saveAccountDetails(db,input);setProfile(p=>p?{...p,name}:p)}} navigate={navigate} signOut={signOut}/>}
 {route==='Roster'&&(rosterSource?<RosterScreen source={rosterSource} entitySource={entitySource} scrollTop={()=>contentScroll.current?.scrollTo({y:0,animated:true})}/>:<Empty title="No school assigned" icon="school-outline" detail="Contact your administrator."/>)}
 {!['Home','Attendance','Sessions','Issues','More','Settings','Profile','Roster','Updates','Trainers','Providers','AdminAttendance','AdminStudents','SchoolAccess','Inventory','Progression','Approvals','Scorecards'].includes(route)&&!(route==='Schools'&&profile.role==='admin')&&<MobileMore key={route} screen={route} profile={profile} db={db} request={request} onRecover={()=>website('/forgot-password')} onSignOut={()=>void run(()=>finishLogout('Password changed. Sign in again.'))}/>}

 </ScrollView><BottomNav role={profile.role} route={route} navigate={navigate}/></>}
 </KeyboardAvoidingView></SafeAreaView>
}
