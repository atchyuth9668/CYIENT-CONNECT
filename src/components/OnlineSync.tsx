'use client'

import { useEffect } from 'react'
import { syncPendingRecords, isOnline } from '@/lib/offline'

const STORES = ['trainer_attendance', 'student_attendance', 'leave_requests', 'issue_reports']

export default function OnlineSync() {
  useEffect(() => {
    let cancelled = false

    async function syncAll() {
      for (const store of STORES) {
        try {
          await syncPendingRecords(store, store)
        } catch {
          // ignore per-store errors
        }
      }
    }

    async function handleOnline() {
      if (cancelled) return
      if (isOnline()) {
        await syncAll()
      }
    }

    const initialSync = async () => {
      if (!cancelled && isOnline()) {
        await syncAll()
      }
    }

    initialSync()
    window.addEventListener('online', handleOnline)
    return () => {
      cancelled = true
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  return null
}
