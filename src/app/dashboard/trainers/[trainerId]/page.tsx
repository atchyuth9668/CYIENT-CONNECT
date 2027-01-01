'use client'
import {useParams} from 'next/navigation'
import EntityProfile from '@/components/entity-profile'
import {AdminDirectory} from '@/components/admin-directory'
export default function TrainerPage(){const {trainerId}=useParams<{trainerId:string}>();return <EntityProfile kind="trainer" id={trainerId} management={<AdminDirectory section="trainers" targetId={trainerId}/>}/>}
