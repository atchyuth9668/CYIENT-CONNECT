'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { getCurrentUser, getUserRole, signOut } from '@/lib/auth'
import { getSchools } from '@/actions/attendance'
import { getLeaveRequests } from '@/actions/leave'
import { getIssueReports } from '@/actions/issues'
import { BarChart3, ClipboardCheck, UsersRound, Calendar, ShieldAlert, Users, LogOut } from 'lucide-react'

export default function DashboardPage() {
  const router = useRouter()
  const [profile, setProfile] = useState<any>(null)
  const [role, setRole] = useState<string | null>(null)
  const [stats, setStats] = useState<any[]>([])

  useEffect(() => {
    loadData()
  }, [])

  async function loadData() {
    const p = await getCurrentUser()
    setProfile(p)
    if (p) {
      const r = await getUserRole()
      setRole(r)
      if (r === 'admin') {
        const { data: schools } = await getSchools()
        setStats([
          { title: 'Schools', value: String(schools?.length || 0), icon: Users, color: 'bg-indigo-100 text-indigo-600' },
          { title: 'Pending Leave', value: '0', icon: Calendar, color: 'bg-orange-100 text-orange-600' },
          { title: 'Open Issues', value: '0', icon: ShieldAlert, color: 'bg-red-100 text-red-600' },
          { title: 'Active Trainers', value: '0', icon: ClipboardCheck, color: 'bg-green-100 text-green-600' },
        ])
      } else if (p.school_id) {
        const { data: leaveReqs } = await getLeaveRequests(p.school_id)
        const { data: issueReqs } = await getIssueReports(p.school_id)
        setStats([
          { title: 'Pending Leave', value: String((leaveReqs || []).filter((r: any) => r.status === 'pending').length), icon: Calendar, color: 'bg-orange-100 text-orange-600' },
          { title: 'Open Issues', value: String((issueReqs || []).filter((r: any) => r.status !== 'approved').length), icon: ShieldAlert, color: 'bg-red-100 text-red-600' },
          { title: 'Total Records', value: '0', icon: Users, color: 'bg-indigo-100 text-indigo-600' },
          { title: 'My Actions', value: 'Ready', icon: UsersRound, color: 'bg-green-100 text-green-600' },
        ])
      }
    }
  }

  async function handleLogout() {
    const { error } = await (await import('@/lib/auth')).signOut()
    if (!error) {
      router.replace('/login')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            {profile ? `${profile.full_name}'s Dashboard` : 'Dashboard'}
          </h1>
          <p className="text-gray-600">
            {role ? `${role.charAt(0).toUpperCase() + role.slice(1)}'s workspace` : 'Loading...'}
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((card) => (
          <div key={card.title} className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className={`w-10 h-10 rounded-lg ${card.color} flex items-center justify-center`}>
                <card.icon className="w-5 h-5" />
              </div>
            </div>
            <p className="text-2xl font-bold text-gray-800">{card.value}</p>
            <p className="text-sm text-gray-500">{card.title}</p>
          </div>
        ))}
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => router.push('/dashboard/attendance')}
            className="flex items-center gap-3 px-4 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors"
          >
            <ClipboardCheck className="w-5 h-5" />
            Trainer Check-in
          </button>
          <button
            onClick={() => router.push('/dashboard/students')}
            className="flex items-center gap-3 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors"
          >
            <UsersRound className="w-5 h-5" />
            Student Attendance
          </button>
          <button
            onClick={() => router.push('/dashboard/issues')}
            className="flex items-center gap-3 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors"
          >
            <ShieldAlert className="w-5 h-5" />
            Report Issue
          </button>
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Reports</h2>
        <p className="text-sm text-gray-600">
          Monthly PDF/Excel reports are available at the Reports page.
        </p>
      </div>
    </div>
  )
}
