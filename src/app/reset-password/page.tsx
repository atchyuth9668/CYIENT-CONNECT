'use client'
import {useEffect,useState,type FormEvent} from 'react'
import Link from 'next/link'
import {createSupabaseBrowserClient} from '@/lib/supabase'
import {changeInitialPassword} from '@/actions/account'
export default function ResetPassword(){
 const [ready,setReady]=useState(false),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{const client=createSupabaseBrowserClient();let live=true
 const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{if(live&&session&&event==='PASSWORD_RECOVERY')setReady(true)})
 const q=new URLSearchParams(window.location.search);const code=q.get('code')
 // SDK may already exchange the PKCE token on initialization.
 if(code)void client.auth.exchangeCodeForSession(code).then(({data,error})=>{if(live&&data.session&&!error)setReady(true)})
 else if(q.has('error'))setError('This reset link is invalid or expired. Request a new one.')
 return()=>{live=false;subscription.unsubscribe()}},[])
 async function submit(e:FormEvent){e.preventDefault();if(!ready||password!==confirm){setError('Passwords do not match.');return}setBusy(true);setError('');try{const client=createSupabaseBrowserClient(),{data:{user},error}=await client.auth.getUser();if(error||!user)throw new Error('Request a new password reset link.');if(user.app_metadata.cyient_must_change_password){const r=await changeInitialPassword(password);if(!r.success)throw new Error(r.error)}else{const {error}=await client.auth.updateUser({password});if(error)throw error;await client.auth.signOut({scope:'global'})}window.location.replace('/login?password_changed=1')}catch(e){setError(e instanceof Error?e.message:'Unable to reset password.')}finally{setBusy(false)}}
 return <main className="min-h-screen bg-slate-100 grid place-items-center p-4"><section className="max-w-md w-full bg-white p-7 border rounded-xl"><h1 className="text-2xl font-semibold">Choose a new password</h1>{!ready&&!error&&<p role="status" className="mt-4 text-sm">Open a valid password reset link from your email.</p>}{ready&&<form className="space-y-4 mt-5" onSubmit={submit}><label>New password<input type="password" minLength={10} maxLength={72} autoComplete="new-password" required className="w-full p-3 border rounded-lg mt-1" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input type="password" autoComplete="new-password" required className="w-full p-3 border rounded-lg mt-1" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="ui-primary w-full" disabled={busy}>Reset password</button></form>}{error&&<p role="alert" className="mt-3 text-red-700">{error}</p>}<Link href="/forgot-password" className="block mt-5 text-indigo-700 text-sm">Request a new link</Link></section></main>
}
