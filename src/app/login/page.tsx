'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth'
import { Eye, EyeOff, ArrowRight, Loader2 } from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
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

  return <main className="auth-shell">
    <div className="auth-brand">
      <img src="/cyails-icon-192.png" alt="" className="brand-logo"/>
      <div><p className="font-semibold text-xl sm:text-3xl tracking-tight leading-tight">CYIENT Connect</p><p className="text-sm text-slate-300 mt-1 sm:mt-3">CyIENT AI Lab for Schools</p></div>
    </div>
    <div className="auth-main">
      <div className="auth-form">
        <h1 className="mb-7">Sign in</h1>
        {changed && <p role="status" className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">Password changed. Sign in with your new password.</p>}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-2">Email address</label>
            <input id="email" autoComplete="username" type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/>
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-2">Password</label>
            <div className="relative"><input id="password" autoComplete="current-password" type={visible?'text':'password'} required value={password} onChange={e=>setPassword(e.target.value)} className="!pr-12"/>
              <button type="button" aria-label={visible?'Hide password':'Show password'} onClick={()=>setVisible(v=>!v)} className="absolute right-1 top-1 bottom-1 px-3 rounded-lg text-slate-500 hover:bg-slate-100">{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button>
            </div>
          </div>
          {error&&<p role="alert" className="text-sm text-red-700 bg-red-50 p-3 rounded-lg">{error}</p>}
          <Link href="/forgot-password" className="block text-right text-sm text-indigo-700">Forgot password?</Link>
          <button type="submit" disabled={loading} className="ui-primary w-full !py-3">{loading?<Loader2 size={17} className="animate-spin"/>:<ArrowRight size={17}/>} {loading?'Signing in…':'Sign in'}</button>
        </form>
        <p className="mt-8 pt-5 border-t border-slate-200 text-sm text-slate-500">Need access? Contact your administrator.</p><div className="flex items-center justify-center gap-4 mt-6"><img className="max-h-12 max-w-28 object-contain" src="/cyails.webp" alt="CyAILS"/><img className="h-12 w-32 object-contain bg-[#123638] px-3 py-2 rounded-md" src="/cyient-foundation.png" alt="Cyient Foundation"/></div>
      </div>
    </div>
  </main>
}
