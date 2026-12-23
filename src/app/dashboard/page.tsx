'use client'
import OverviewDashboard from '@/components/overview-dashboard'
import {SchoolSummary} from '@/components/school-summary'
import {useStaff} from '@/components/staff-context'
import {isOversight} from '@/lib/expansion'
export default function DashboardPage(){return isOversight(useStaff().role)?<SchoolSummary/>:<OverviewDashboard/>}
