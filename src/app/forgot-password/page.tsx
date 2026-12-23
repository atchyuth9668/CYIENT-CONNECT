'use client'
import {useState,type FormEvent} from 'react'
import Link from 'next/link'
import {createSupabaseBrowserClient} from '@/lib/supabase'
export default function ForgotPassword(){
 const [email,setEmail]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const {error}=await createSupabaseBrowserClient().auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/reset-password'});if(error&&error.status!==404)throw error;setSent(true)}catch{setError('Could not send a reset link. Please try again later.')}finally{setBusy(false)}}
 return <main className="min-h-screen bg-slate-100 grid place-items-center p-4"><section className="max-w-md w-full bg-white p-7 border rounded-xl"><h1 className="text-2xl font-semibold">Reset password</h1>{sent?<p role="status" className="mt-4 text-sm">If the email belongs to an account, a reset link will be sent. Open it in this browser.</p>:<form className="space-y-4 mt-5" onSubmit={submit}><label>Email address<input type="email" autoComplete="email" required className="w-full p-3 border rounded-lg mt-1" value={email} onChange={e=>setEmail(e.target.value)}/></label>{error&&<p role="alert" className="text-red-700">{error}</p>}<button className="ui-primary w-full" disabled={busy}>Send reset link</button></form>}<Link href="/login" className="block mt-5 text-indigo-700 text-sm">Back to sign in</Link></section></main>
}
