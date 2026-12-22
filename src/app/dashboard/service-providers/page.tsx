'use client'

import {useEffect,useRef,useState,type FormEvent} from 'react'
import {Building2,CheckCircle2,Clipboard,Loader2,Plus,Search,ShieldCheck,UsersRound,Wrench} from 'lucide-react'
import {useStaff} from '@/components/staff-context'
import {archiveServiceProvider,provisionServiceProvider,saveServiceProvider} from '@/actions/service-providers'
import {permanentlyDeleteStaff,restoreDeleted} from '@/actions/management'
import {fetchServiceProviderDirectory,providerOperationMessage as msg,type ProviderDirectory,type ProviderInput,type ProviderRecord} from '@/lib/service-providers'

const field='w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100'
const outline='inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const primary='inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50'
const blank=():ProviderInput=>({full_name:'',phone:'',email:'',is_active:true})
type Credential={email:string;password:string}
type Confirm={kind:'archive'|'permanent';provider:ProviderRecord}

export default function ServiceProvidersPage(){
  const profile=useStaff()
  const [directory,setDirectory]=useState<ProviderDirectory>({providers:[],activeSchoolCount:0})
  const [form,setForm]=useState<ProviderInput>(blank)
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[loadError,setLoadError]=useState('')
  const [notice,setNotice]=useState<{type:'success'|'error';text:string}|null>(null)
  const [query,setQuery]=useState('')
  const [credential,setCredential]=useState<Credential|null>(null),[copied,setCopied]=useState(false)
  const [confirm,setConfirm]=useState<Confirm|null>(null),[confirmText,setConfirmText]=useState('')
  const formRef=useRef<HTMLFormElement>(null),dialog=useRef<HTMLDialogElement>(null)
  const request=useRef<AbortController|null>(null)
  const [hasLoaded,setHasLoaded]=useState(false)
  async function load(){
    request.current?.abort()
    const controller=new AbortController()
    request.current=controller
    setLoading(true);setLoadError('')
    const timer=setTimeout(()=>controller.abort(),15000)
    try{
      const result=await fetchServiceProviderDirectory(controller.signal)
      if(request.current!==controller)return
      if(result.success){setDirectory(result.data);setHasLoaded(true)}
      else setLoadError(controller.signal.aborted?'The directory request timed out. Please retry.':result.error)
    }finally{
      clearTimeout(timer)
      if(request.current===controller){setLoading(false);request.current=null}
    }
  }
  useEffect(()=>{
    if(profile.role==='admin')void load();else setLoading(false)
    return()=>{const pending=request.current;request.current=null;pending?.abort()}
  },[profile.role])
  useEffect(()=>{if(confirm&&!dialog.current?.open)dialog.current?.showModal()},[confirm])

  const live=directory.providers.filter(p=>!p.deleted_at), archived=directory.providers.filter(p=>p.deleted_at)
  const editing=live.find(p=>p.id===form.id)
  const activeAccounts=live.filter(p=>p.is_active&&p.user_id).length
  const visibleProviders=live.filter(p=>(p.full_name+' '+(p.email||'')+' '+(p.phone||'')).toLowerCase().includes(query.trim().toLowerCase()))
  function clear(){setForm(blank())}
  function edit(p:ProviderRecord){
    setNotice(null);setForm({id:p.id,full_name:p.full_name,phone:p.phone||'',email:p.email||'',is_active:p.is_active})
    formRef.current?.scrollIntoView({behavior:'smooth',block:'start'})
  }
  async function submit(e:FormEvent){
    e.preventDefault();if(busy)return
    setBusy(true);setNotice(null)
    try{
      const result=await saveServiceProvider(form)
      if(!result.success)throw new Error(result.error)
      if(result.temporaryPassword){setCredential({email:form.email.trim().toLowerCase(),password:result.temporaryPassword});setCopied(false)}
      setNotice({type:'success',text:form.id?'Service provider details updated.':'Service provider and login created with automatic access to all active schools.'})
      clear();await load()
    }catch(e){setNotice({type:'error',text:msg(e)})}
    finally{setBusy(false)}
  }
  async function provision(p:ProviderRecord){
    if(busy)return
    setBusy(true);setNotice(null)
    try{const result=await provisionServiceProvider(p.id);if(!result.success)throw new Error(result.error)
      if(result.temporaryPassword){setCredential({email:p.email||'',password:result.temporaryPassword});setCopied(false)}
      setNotice({type:'success',text:'Service provider login created.'});await load()
    }catch(e){setNotice({type:'error',text:msg(e)})}finally{setBusy(false)}
  }
  async function restore(p:ProviderRecord){
    setBusy(true);setNotice(null)
    try{const r=await restoreDeleted('staff',p.id);if(!r.success)throw new Error(r.error);setNotice({type:'success',text:'Service provider restored as inactive. Edit the account to activate access to all schools.'});await load()}
    catch(e){setNotice({type:'error',text:msg(e)})}finally{setBusy(false)}
  }
  function closeConfirm(){dialog.current?.close();setConfirm(null);setConfirmText('')}
  async function remove(){
    if(!confirm||busy)return
    const target=confirm.provider,permanent=confirm.kind==='permanent'
    if(permanent&&confirmText!==(target.email||target.full_name))return
    setBusy(true);setNotice(null)
    try{
      const r=permanent?await permanentlyDeleteStaff(target.id,confirmText):await archiveServiceProvider(target.id)
      if(!r.success)throw new Error(r.error)
      if(form.id===target.id)clear()
      if(credential?.email===target.email)setCredential(null)
      closeConfirm();setNotice({type:'success',text:permanent?'Unused service provider permanently deleted.':'Service provider archived. School access removed; issue history retained.'});await load()
    }catch(e){closeConfirm();setNotice({type:'error',text:msg(e)})}finally{setBusy(false)}
  }

  if(profile.role!=='admin')return <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">Administrator access required.</p>
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">Service providers</h1><p className="mt-1 text-sm text-slate-500">Create support accounts for issue resolution across all active schools.</p></div>
      <button type="button" className={outline} disabled={loading||busy} onClick={()=>void load()}>{loading?<Loader2 size={16} className="animate-spin"/>:null}Refresh</button>
    </header>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {[{label:'Service providers',value:live.length,icon:UsersRound},{label:'Active accounts',value:activeAccounts,icon:ShieldCheck},{label:'Schools with support access',value:activeAccounts?directory.activeSchoolCount:0,icon:Building2}].map(item=><div key={item.label} className="rounded-xl bg-white border border-slate-200 p-4 flex gap-3 items-center"><div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600"><item.icon size={21}/></div><div><p className="text-xs font-medium text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{loading||!hasLoaded?'—':item.value}</p></div></div>)}
    </div>
    {notice&&<p role={notice.type==='error'?'alert':'status'} className={'rounded-xl p-4 text-sm '+(notice.type==='success'?'bg-emerald-50 text-emerald-800':'bg-red-50 text-red-800')}>{notice.text}</p>}
    {loadError&&<div role="alert" className="bg-red-50 text-red-800 rounded-xl p-4 text-sm"><p>{loadError}</p><div className="mt-2 flex flex-wrap gap-3"><button type="button" className="font-semibold underline" onClick={()=>void load()}>Retry</button><button type="button" className="font-semibold underline" onClick={()=>window.location.reload()}>Reload page</button></div></div>}
    {credential&&<section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-3" aria-label="New login credentials">
      <div className="flex items-center gap-2 font-semibold text-emerald-900"><CheckCircle2 size={20}/> New login credentials</div>
      <p className="text-sm text-emerald-900">Share these details privately with the service provider. The temporary password is displayed only for this creation session and must be changed on first sign-in.</p>
      <div className="grid sm:grid-cols-2 gap-3"><div className="rounded-lg bg-white border border-emerald-100 p-3"><p className="text-xs text-slate-500">Email</p><p className="font-medium break-all">{credential.email}</p></div><div className="rounded-lg bg-white border border-emerald-100 p-3"><p className="text-xs text-slate-500">Temporary password</p><p className="font-mono text-sm font-semibold break-all">{credential.password}</p></div></div>
      <div className="flex flex-wrap gap-2"><button className={outline+' bg-white'} type="button" onClick={async()=>{try{await navigator.clipboard.writeText('Email: '+credential.email+'\nTemporary password: '+credential.password);setCopied(true)}catch{setCopied(false);setNotice({type:'error',text:'Clipboard not available. Copy the credentials manually.'})}}}><Clipboard size={16}/>{copied?'Copied':'Copy login details'}</button><button type="button" className={outline+' bg-white'} onClick={()=>{setCredential(null);setCopied(false)}}>Dismiss credentials</button></div>
    </section>}
    <form ref={formRef} onSubmit={submit} className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex gap-3 items-center mb-5"><span className="bg-indigo-50 text-indigo-600 rounded-lg p-2.5"><Wrench size={20}/></span><h2 className="text-lg font-semibold">{form.id?'Edit service provider':'Create service provider'}</h2></div>
      <div className="grid lg:grid-cols-2 gap-6">
        <fieldset disabled={busy} className="space-y-4 min-w-0">
          <label className="block text-sm font-medium">Full name<input className={field+' mt-1'} value={form.full_name} required maxLength={150} placeholder="Service provider name" onChange={e=>setForm(f=>({...f,full_name:e.target.value}))}/></label>
          <label className="block text-sm font-medium">Mobile number<input className={field+' mt-1'} value={form.phone} type="tel" required maxLength={25} placeholder="Mobile number" onChange={e=>setForm(f=>({...f,phone:e.target.value}))}/></label>
          <label className="block text-sm font-medium">Login email<input className={field+' mt-1'} type="email" required maxLength={254} value={form.email} readOnly={!!editing?.user_id} placeholder="name@example.com" onChange={e=>setForm(f=>({...f,email:e.target.value}))}/>{editing?.user_id&&<span className="block text-xs text-slate-500 mt-1">This email is linked to the existing login.</span>}</label>
          <label className="flex items-start gap-2 text-sm font-medium"><input type="checkbox" className="mt-1 accent-indigo-600" checked={form.is_active} onChange={e=>setForm(f=>({...f,is_active:e.target.checked}))}/><span>Active account<span className="block text-xs font-normal text-slate-500">Inactive accounts cannot access the workspace.</span></span></label>
          {!form.id&&<p className="text-xs text-slate-500">A login and a unique temporary password are created automatically. No trainer account is needed.</p>}
        </fieldset>
        <section className="min-w-0 rounded-xl border border-indigo-100 bg-indigo-50/50 p-5 space-y-3 self-start" aria-label="Automatic school access">
          <div className="flex items-center gap-3"><span className="rounded-lg bg-white p-2 text-indigo-600"><Building2 size={20}/></span><div><h3 className="font-semibold text-slate-900">All active schools</h3><p className="text-sm text-indigo-700">{loading?'Loading schools…':!hasLoaded?'School count unavailable':directory.activeSchoolCount.toLocaleString('en-IN')+(directory.activeSchoolCount===1?' active school':' active schools')} · Automatic access</p></div></div>
          <p className="text-sm text-slate-700">Active service providers can view, inspect and resolve issues at every active school. Newly added or reactivated schools are connected automatically.</p>
          <p className="text-xs text-slate-500">Inactive and archived schools are excluded. No access to student records or trainer attendance is granted.</p>
          {!form.is_active&&<p className="text-sm font-medium text-amber-700">School access is suspended while this account is inactive.</p>}
        </section>
      </div>
      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2"><button type="submit" className={primary} disabled={busy||loading||!hasLoaded||!!loadError}>{busy?<Loader2 size={16} className="animate-spin"/>:form.id?null:<Plus size={16}/>} {busy?'Saving…':form.id?'Save changes':'Create service provider'}</button><button type="button" className={outline} disabled={busy} onClick={clear}>{form.id?'Cancel edit':'Clear'}</button></div>
    </form>
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Service provider directory{hasLoaded?' ('+live.length+')':''}</h2><label className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input aria-label="Search service providers" placeholder="Search name, email or mobile" className={field+' pl-9 sm:min-w-64'} value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
      {loading?<p role="status" className="p-8 text-center text-sm text-slate-500">Loading service providers…</p>:!hasLoaded?<p className="p-8 text-center text-sm text-slate-500">The directory is unavailable. Retry above.</p>:visibleProviders.length?<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-slate-500 border-b border-slate-200"><tr>{['Name & contact','School access','Account','Actions'].map(h=><th key={h} className="p-4 font-medium">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visibleProviders.map(p=><tr key={p.id}><td className="p-4"><p className="font-semibold text-slate-900">{p.full_name}</p><p className="text-xs text-slate-500 break-all mt-1">{p.email||'No email'}</p><p className="text-xs text-slate-500">{p.phone||'—'}</p></td><td className="p-4"><p className="font-medium text-slate-800">All active schools</p><p className="text-xs mt-1 text-slate-500">{!p.is_active?'Access suspended':!p.user_id?'Available when login is linked':directory.activeSchoolCount.toLocaleString('en-IN')+' schools · Automatic'}</p></td><td className="p-4"><span className={'rounded-full px-2.5 py-1 text-xs font-medium '+(p.is_active&&p.user_id?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600')}>{!p.is_active?'Inactive':p.user_id?'Active':'No login'}</span><p className="text-xs text-slate-500 mt-2">{p.user_id?'Login linked':'Not linked'}</p></td><td className="p-4"><div className="flex flex-wrap gap-3"><button type="button" disabled={busy} className="font-medium text-indigo-600 disabled:opacity-50" onClick={()=>edit(p)}>Edit</button>{!p.user_id&&p.is_active&&p.email&&<button type="button" disabled={busy} className="font-medium text-indigo-600" onClick={()=>void provision(p)}>Create login</button>}<button type="button" disabled={busy} className="font-medium text-red-600 disabled:opacity-50" onClick={()=>setConfirm({kind:'archive',provider:p})}>Archive</button></div></td></tr>)}</tbody></table></div>:<div className="p-10 text-center text-slate-500"><Wrench size={28} className="mx-auto text-slate-400 mb-3"/><p className="font-medium text-slate-700">{query?'No matching service providers':'No service providers yet'}</p><p className="text-sm mt-1">{query?'Try another search.':'Create a service provider above to get started.'}</p></div>}
    </section>
    {archived.length>0&&<details className="rounded-xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer font-semibold">Archived service providers ({archived.length})</summary><p className="text-xs text-slate-500 mt-2">Restore as inactive, or permanently delete an unused account. Accounts with issue or file history stay archived.</p><div className="divide-y divide-slate-100 mt-3">{archived.map(p=><div key={p.id} className="py-3 flex flex-wrap gap-3 items-center justify-between"><div><p className="text-sm font-medium">{p.full_name}</p><p className="text-xs text-slate-500">{p.email}</p></div><div className="flex gap-3"><button type="button" disabled={busy} className="text-xs text-indigo-600 font-medium" onClick={()=>void restore(p)}>Restore</button><button type="button" disabled={busy} className="text-xs text-red-600 font-medium" onClick={()=>{setConfirmText('');setConfirm({kind:'permanent',provider:p})}}>Delete permanently</button></div></div>)}</div></details>}
    {confirm&&<dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)closeConfirm()}} aria-labelledby="confirm-title" className="fixed m-auto w-[calc(100%-2rem)] max-w-md p-6 rounded-xl shadow-xl border border-slate-200 backdrop:bg-slate-900/50"><h2 id="confirm-title" className="text-lg font-bold">{confirm.kind==='archive'?'Archive service provider?':'Permanently delete service provider?'}</h2><p className="mt-2 font-medium">{confirm.provider.full_name}</p><p className="text-sm mt-2 text-slate-600">{confirm.kind==='archive'?'The login loses access to all schools. Historical issues and photos remain.':'This cannot be undone. Only unused accounts without operational or stored-file history can be permanently deleted.'}</p>{confirm.kind==='permanent'&&<label className="block mt-4 text-sm font-medium">Type <strong className="break-all">{confirm.provider.email||confirm.provider.full_name}</strong> to confirm<input className={field+' mt-1'} value={confirmText} onChange={e=>setConfirmText(e.target.value)} disabled={busy} autoComplete="off"/></label>}<div className="mt-6 flex justify-end gap-2"><button type="button" className={outline} autoFocus disabled={busy} onClick={closeConfirm}>Cancel</button><button type="button" className="rounded-lg bg-red-600 text-white font-medium px-4 py-2 disabled:opacity-50" disabled={busy||(confirm.kind==='permanent'&&confirmText!==(confirm.provider.email||confirm.provider.full_name))} onClick={()=>void remove()}>{busy?'Working…':confirm.kind==='archive'?'Archive account':'Delete permanently'}</button></div></dialog>}
  </div>
}
