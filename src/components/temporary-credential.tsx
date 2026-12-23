'use client'
import {useEffect,useRef,useState} from 'react'
export type Credential={email:string;password:string;expiresAt?:string}
export function TemporaryCredential({credential,onClose}:{credential:Credential;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),[copied,setCopied]=useState(false)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();onClose()}} className="fixed m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-white p-6 backdrop:bg-slate-900/50" aria-labelledby="credential-title">
 <h2 id="credential-title" className="text-lg font-semibold">Temporary login</h2>
 <p className="mt-2 text-sm text-slate-600">Share privately with this staff member. The password must be changed at first sign-in and is displayed only now.</p>
 <dl className="mt-4 space-y-3 rounded-lg border bg-slate-50 p-4 text-sm"><div><dt>Email</dt><dd className="font-semibold break-all">{credential.email}</dd></div><div><dt>Temporary password</dt><dd className="font-mono break-all select-all">{credential.password}</dd></div>{credential.expiresAt&&<div><dt>Expires (IST)</dt><dd>{new Date(credential.expiresAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})}</dd></div>}</dl>
 <div className="flex gap-2 mt-5 justify-end"><button className="ui-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(credential.password);setCopied(true)}catch{setCopied(false)}}}>{copied?'Copied':'Copy password'}</button><button className="ui-primary" onClick={onClose}>Done</button></div>
 </dialog>
}
