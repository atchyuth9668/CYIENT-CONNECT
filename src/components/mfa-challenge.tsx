'use client'
import {useEffect,useState,type FormEvent} from 'react'
import {createSupabaseBrowserClient} from '@/lib/supabase'
export function MfaChallenge({onVerified,onSignOut}:{onVerified:()=>void;onSignOut:()=>void}){
 const [factor,setFactor]=useState(''),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 useEffect(()=>{let active=true;void createSupabaseBrowserClient().auth.mfa.listFactors().then(({data,error})=>{if(!active)return;if(error)setError(error.message);else {const f=data.totp.find(f=>f.status==='verified');if(f)setFactor(f.id);else setError('No verified authenticator is available. Contact your administrator.')}});return()=>{active=false}},[])
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const {error}=await createSupabaseBrowserClient().auth.mfa.challengeAndVerify({factorId:factor,code});if(error)throw error;onVerified()}catch(e){setError(e instanceof Error?e.message:'Verification failed.')}finally{setBusy(false)}}
 return <main className="min-h-screen bg-slate-100 grid place-items-center p-5"><section className="max-w-md w-full bg-white rounded-xl border p-7"><h1 className="text-2xl font-semibold">Verify your sign-in</h1><form className="mt-5 space-y-4" onSubmit={submit}><label className="block text-sm">Authenticator code<input className="w-full mt-1 border rounded-lg p-3" autoComplete="one-time-code" inputMode="numeric" required pattern="[0-9]{6}" value={code} onChange={e=>setCode(e.target.value)}/></label>{error&&<p role="alert" className="text-red-700">{error}</p>}<button className="ui-primary w-full" disabled={busy||!factor}>{busy?'Verifying…':'Verify'}</button></form><button className="ui-secondary w-full mt-3" onClick={onSignOut}>Sign out</button></section></main>
}
