'use server'

import { createServerClient } from '@/lib/supabase'
import { queueOfflineRecord, isOnline } from '@/lib/offline'
import type { LeaveRequest } from '@/types/database'

export interface LeaveRequestResult {
  success: boolean
  error?: string
  data?: LeaveRequest
}

export async function submitLeaveRequest(
  trainerId: string,
  schoolId: string,
  startDate: string,
  endDate: string,
  reason: string
): Promise<LeaveRequestResult> {
  const supabase = createServerClient()

  const idempotencyKey = `leave_${trainerId}_${startDate}_${endDate}_${Date.now()}`

  const record: Partial<LeaveRequest> & { idempotency_key: string } = {
    trainer_id: trainerId,
    school_id: schoolId,
    start_date: startDate,
    end_date: endDate,
    reason,
    status: 'pending',
    idempotency_key: idempotencyKey,
  }

  if (!isOnline()) {
    await queueOfflineRecord('leave_requests', record)
    return { success: true }
  }

  const { data, error } = await supabase.from('leave_requests').insert(record).select().single()

  if (error) return { success: false, error: error.message }
  return { success: true, data: data as LeaveRequest }
}

export async function approveLeaveRequest(
  leaveId: string,
  approverId: string,
  reject: boolean,
  rejectionReason?: string
): Promise<{ success: boolean; error?: string }> {
  // Mandatory rejection reason for rejections
  if (reject && (!rejectionReason || rejectionReason.trim() === '')) {
    return { success: false, error: 'Rejection reason is required.' }
  }

  const supabase = createServerClient()

  const updates: Partial<LeaveRequest> = {
    status: reject ? 'rejected' : 'approved',
    approved_by: approverId,
    approved_at: new Date().toISOString(),
    rejection_reason: reject ? rejectionReason : null,
  }

  const { error } = await supabase.from('leave_requests').update(updates).eq('id', leaveId)

  if (error) return { success: false, error: error.message }
  return { success: true }
}

export async function getLeaveRequests(schoolId: string, trainerId?: string) {
  const supabase = createServerClient()
  let query = supabase
    .from('leave_requests')
    .select('*, trainer:trainer_id(full_name, role)')
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })

  if (trainerId) {
    query = query.eq('trainer_id', trainerId)
  }

  const { data, error } = await query
  return { data, error }
}
