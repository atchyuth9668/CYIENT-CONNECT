import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

let browserClient: SupabaseClient | undefined

// All browser modules share one auth client and its cookie-backed session.
export function createSupabaseBrowserClient():SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Supabase configuration is missing.')
  if (typeof window === 'undefined') return createBrowserClient(url, key)
  return browserClient ??= createBrowserClient(url, key)
}
