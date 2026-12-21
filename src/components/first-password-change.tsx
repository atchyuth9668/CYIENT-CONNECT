'use client'
import {useState,type FormEvent} from 'react'
import {useRouter} from 'next/navigation'
import {LockKeyhole} from 'lucide-react'
import {changeInitialPassword} from '@/actions/account'

export default function FirstPasswordChange({name,onSignOut}:{name:string;onSignOut:()=>Promise<void>}){
 const [password,setPassword]=useState(''),[confirm,setConfirm]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const router=useRouter()
 async function submit(e:FormEvent){
  e.preventDefault();setError('')
  if(password!==confirm){setError('The passwords do not match.');return}
  setBusy(true)
  try{
   const result=await changeInitialPassword(password)
   if(!result.success)throw new Error(result.error)
   // A complete navigation discards the old cached session and workspace state.
   window.location.replace('/login?password_changed=1')
  }catch(e){setError(e instanceof Error?e.message:'Password change failed.');setBusy(false)}
 }
 return <main className="min-h-screen bg-slate-100 flex items-center justify-center p-5">
  <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 w-full max-w-md">
   <div className="w-12 h-12 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600 mb-5"><LockKeyhole size={25}/></div>
   <h1 className="text-2xl text-slate-900 font-bold">Set your new password</h1>
   <p className="mt-2 text-sm text-slate-600">Welcome, {name}. Your temporary password must be changed before opening your trainer workspace.</p>
   <form onSubmit={submit} className="space-y-4 mt-6">
    <label className="block text-sm font-medium text-slate-700">New password<input type="password" autoComplete="new-password" required minLength={10} maxLength={72} value={password} onChange={e=>setPassword(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 p-2.5"/><span className="block text-xs text-slate-500 mt-1">At least 10 characters. Do not reuse the temporary password.</span></label>
    <label className="block text-sm font-medium text-slate-700">Confirm new password<input type="password" autoComplete="new-password" required minLength={10} maxLength={72} value={confirm} onChange={e=>setConfirm(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 p-2.5"/></label>
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    <button disabled={busy} className="w-full rounded-lg bg-indigo-600 text-white py-2.5 font-medium disabled:opacity-50">{busy?'Updating password…':'Change password and sign in'}</button>
   </form>
   <button disabled={busy} type="button" onClick={async()=>{await onSignOut();router.replace('/login')}} className="w-full text-center text-sm text-slate-600 mt-4 hover:text-indigo-700">Sign out</button>
  </section>
 </main>
}
