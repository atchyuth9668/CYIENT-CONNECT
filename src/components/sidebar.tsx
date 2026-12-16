import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  LayoutDashboard,
  ClipboardCheck,
  FileText,
  Users,
  UsersRound,
  BarChart3,
  LogOut,
  Settings,
  ShieldAlert,
  Calendar,
} from 'lucide-react'

const navItems = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Trainer Attendance', href: '/dashboard/attendance', icon: ClipboardCheck },
  { name: 'Student Attendance', href: '/dashboard/students', icon: UsersRound },
  { name: 'Leave Requests', href: '/dashboard/leave', icon: Calendar },
  { name: 'Issue Reports', href: '/dashboard/issues', icon: ShieldAlert },
  { name: 'Reports', href: '/dashboard/reports', icon: BarChart3 },
  { name: 'Schools', href: '/dashboard/schools', icon: Users },
  { name: 'Settings', href: '/dashboard/settings', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()
  return (
    <aside className="w-64 bg-white border-r border-gray-200 flex flex-col">
      <div className="p-6 flex items-center gap-2 border-b border-gray-100">
        <ShieldAlert className="w-8 h-8 text-indigo-600" />
        <span className="text-xl font-bold text-gray-800">CYIENT AI LABS</span>
      </div>
      <nav className="flex-1 px-4 space-y-1">
        {navItems.map((item) => (
          <Link
            key={item.name}
            href={item.href}
            className={`flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
              pathname === item.href
                ? 'bg-indigo-50 text-indigo-700'
                : 'text-gray-600 hover:bg-gray-100'
            }`}
          >
            <item.icon className="w-5 h-5" />
            {item.name}
          </Link>
        ))}
      </nav>
      <div className="p-4 border-t border-gray-100">
        <Link
          href="/logout"
          className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors"
        >
          <LogOut className="w-5 h-5" />
          Sign out
        </Link>
      </div>
    </aside>
  )
}
