import { BarChart3, ClipboardCheck, UsersRound, Calendar, ShieldAlert, Users } from 'lucide-react'

const statCards = [
  { title: 'Schools', value: '50', icon: Users, color: 'bg-indigo-100 text-indigo-600' },
  { title: 'Trainers Checked In', value: '12', icon: ClipboardCheck, color: 'bg-green-100 text-green-600' },
  { title: 'Pending Leave', value: '3', icon: Calendar, color: 'bg-orange-100 text-orange-600' },
  { title: 'Open Issues', value: '5', icon: ShieldAlert, color: 'bg-red-100 text-red-600' },
]

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Dashboard</h1>
        <p className="text-gray-600">STEM ROBO training management overview</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div key={card.title} className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
            <div className={`flex items-center justify-between mb-4`}>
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
          <button className="flex items-center gap-3 px-4 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors">
            <ClipboardCheck className="w-5 h-5" />
            Trainer Check-in
          </button>
          <button className="flex items-center gap-3 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors">
            <UsersRound className="w-5 h-5" />
            Student Attendance
          </button>
          <button className="flex items-center gap-3 px-4 py-3 bg-white text-gray-700 border border-gray-200 rounded-lg font-medium hover:bg-gray-50 transition-colors">
            <ShieldAlert className="w-5 h-5" />
            Report Issue
          </button>
        </div>
      </div>
    </div>
  )
}
