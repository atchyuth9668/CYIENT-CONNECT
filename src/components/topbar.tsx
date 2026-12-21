'use client'

import { usePathname } from 'next/navigation'
import { Sun, Menu, Bell, User } from 'lucide-react'

export function TopBar() {
  const pathname = usePathname()
  return (
    <header className="bg-white border-b border-gray-200 px-6 h-16 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <Menu className="w-6 h-6 text-gray-500 cursor-pointer hidden md:hidden" />
        <h1 className="text-lg font-semibold text-gray-800 hidden sm:block">
          {pathname === '/dashboard' ? 'Dashboard' : pathname.split('/').pop()?.replace(/-/g, ' ') || 'Dashboard'}
        </h1>
      </div>
      <div className="flex items-center gap-3">
        <Bell className="w-6 h-6 text-gray-500 cursor-pointer" />
        <div className="flex items-center gap-2 pl-4 border-l border-gray-200">
          <User className="w-5 h-5 text-gray-500" />
          <span className="text-sm font-medium text-gray-700 hidden sm:block">Admin</span>
        </div>
      </div>
    </header>
  )
}
