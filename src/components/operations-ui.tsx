'use client'
import {useCallback,useEffect,useState,type ReactNode} from 'react'
import {useSchools} from './use-schools'
import {useStaff} from './staff-context'
import {ChevronLeft,ChevronRight,RefreshCw} from 'lucide-react'
import {toCsv} from '@/lib/operations'
export const field='w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm focus:ring-2 focus:ring-indigo-100'
export const panel='bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4'
export function useRemote<T>(load:()=>Promise<T>,enabled=true){
 const [result,setResult]=useState<{data:T|null;error:string;loading:boolean}>({data:null,error:'',loading:true}),[revision,setRevision]=useState(0)
 const refresh=useCallback(()=>setRevision(r=>r+1),[])
 useEffect(()=>{let live=true;Promise.resolve().then(()=>{if(live)setResult({data:null,error:'',loading:enabled});return enabled?load():null}).then(data=>{if(live)setResult({data,error:'',loading:false})}).catch(e=>{if(live)setResult({data:null,error:e instanceof Error?e.message:'Unable to load records.',loading:false})});return()=>{live=false}},[load,enabled,revision])
 return {...result,refresh}
}
export function SchoolPicker({schoolId,setSchoolId,schools,disabled=false}:{schoolId:string;setSchoolId:(id:string)=>void;schools:{id:string;name:string}[];disabled?:boolean}){
 return <label className="block text-sm font-medium">School<select className={field+' mt-1'} value={schoolId} disabled={disabled} onChange={e=>setSchoolId(e.target.value)}><option value="">Select school</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
}
export function useOperationSchool(){const profile=useStaff(),school=useSchools();return {...school,profile}}
export function Notice({message,error=false}:{message:string;error?:boolean}){return message?<p role={error?'alert':'status'} className={'rounded-lg p-3 text-sm '+(error?'bg-red-50 text-red-800':'bg-slate-100 text-slate-700')}>{message}</p>:null}
export function RemoteState({loading,error,empty,children,retry}:{loading:boolean;error:string;empty:boolean;children:ReactNode;retry:()=>void}){
 return error?<div className="bg-red-50 text-red-800 rounded-lg p-4 flex justify-between gap-3" role="alert"><span>{error}</span><button className="ui-secondary" onClick={retry}>Retry</button></div>:loading?<p role="status" className="p-8 text-center text-slate-500">Loading…</p>:empty?<p className="p-8 text-center text-slate-500">No records found.</p>:<>{children}</>
}
export function Pagination({page,count,pageSize,onChange}:{page:number;count:number;pageSize:number;onChange:(p:number)=>void}){
 return <div className="flex items-center justify-between gap-2 text-sm"><span className="text-slate-500">{count?Math.min(page*pageSize+1,count)+'–'+Math.min((page+1)*pageSize,count)+' of '+count:'0 records'}</span><div className="flex gap-2"><button className="ui-secondary" disabled={page===0} onClick={()=>onChange(page-1)}><ChevronLeft size={16}/> Previous</button><button className="ui-secondary" disabled={(page+1)*pageSize>=count} onClick={()=>onChange(page+1)}>Next <ChevronRight size={16}/></button></div></div>
}
export function Refresh({onClick,disabled=false}:{onClick:()=>void;disabled?:boolean}){return <button className="ui-secondary" onClick={onClick} disabled={disabled}><RefreshCw size={16}/> Refresh</button>}
export function downloadCsv(name:string,rows:unknown[][]){const b=new Blob(['\uFEFF'+toCsv(rows)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
