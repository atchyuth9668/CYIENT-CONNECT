'use client'
import {useParams} from 'next/navigation'
import EntityProfile from '@/components/entity-profile'
export default function StudentPage(){const {studentId}=useParams<{studentId:string}>();return <EntityProfile kind="student" id={studentId}/>}
