'use client'
import { createContext, useContext } from 'react'
import type { StaffProfile } from '@/types/database'
export const ProfileContext = createContext<StaffProfile | null>(null)
export function useStaff() {
  const profile = useContext(ProfileContext)
  if (!profile) throw new Error('Staff workspace is not available')
  return profile
}
