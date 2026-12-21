'use client'
import {useEffect,useState} from 'react'
import {useStaff} from './staff-context'
import {getSchools} from '@/actions/attendance'
export function useSchools(){
  const profile=useStaff()
  const [schools,setSchools]=useState<{id:string;name:string}[]>([])
  const [schoolId,setSchoolId]=useState(profile.school_id||'')
  const [schoolError,setSchoolError]=useState('')
  useEffect(()=>{let live=true;getSchools().then(({data,error})=>{
    if(!live)return
    if(error)throw new Error(error.message)
    const items=data||[];setSchools(items)
    setSchoolId(prev=>items.some(s=>s.id===prev)?prev:items.length===1?items[0].id:'')
  }).catch(e=>{if(live)setSchoolError(e.message)});return()=>{live=false}},[])
  return {schools,schoolId,setSchoolId,schoolError}
}
