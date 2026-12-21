'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth'
import { Mail, Lock, ShieldCheck, ArrowRight } from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [changed, setChanged] = useState(false)
  useEffect(()=>{setChanged(new URLSearchParams(window.location.search).get('password_changed')==='1')},[])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const { error: err } = await signIn(email.trim(), password)
      if (err) throw err
      router.replace('/dashboard')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please retry.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100">
      <div className="w-full max-w-md mx-auto p-8 bg-white border border-slate-200 rounded-2xl shadow-lg">
        <div className="flex justify-center mb-8">
          <ShieldCheck className="w-12 h-12 text-indigo-600" />
        </div>
        <h1 className="text-center text-2xl font-bold">CYIENT AI LABS</h1><p className="text-center text-slate-500 mb-8">Sign in to your training workspace</p>
        {changed && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Your password has been changed. Sign in with your new password.</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-9" />
            <input
              id="email" autoComplete="username" type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
              placeholder="you@school.edu"
            />
          </div>
          <div className="relative">
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <Lock className="w-4 h-4 text-gray-400 absolute left-3 top-9" />
            <input
              id="password" autoComplete="current-password" type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
              placeholder="••••••••"
            />
          </div>
          {error && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-md">{error}</p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 text-white py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
          >
            {loading ? 'Signing in...' : 'Sign in'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
        <p className="text-center text-sm text-gray-600 mt-6">
          Contact your administrator to create an account.
        </p>
      </div>
    </div>
  )
}
