'use client'

import {useStaff} from '@/components/staff-context'
import AdminTrainerAttendance from '@/components/admin-trainer-attendance'
import TrainerCheckIn from '@/components/trainer-check-in'

export default function TrainerAttendancePage(){
 const profile=useStaff()
 if(profile.role==='admin')return <AdminTrainerAttendance/>
 if(profile.role!=='trainer')return <p>Trainer attendance access requires a trainer or administrator.</p>
 return <TrainerCheckIn/>
}
