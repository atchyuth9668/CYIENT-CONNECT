'use server'

import { createServerClient } from '@/lib/supabase'
import { queueOfflineRecord, isOnline } from '@/lib/offline'
import type { IssueReport } from '@/types/database'

export interface IssueReportResult {
  success: boolean
  error?: string
  data?: IssueReport
}

export async function submitIssueReport(
  trainerId: string,
  schoolId: string,
  category: string,
  description: string,
  beforePhotoUrls: string[] = []
): Promise<IssueReportResult> {
  const supabase = createServerClient()

  const idempotencyKey = `issue_${trainerId}_${category}_${Date.now()}`

  const record: Partial<IssueReport> & { idempotency_key: string } = {
    trainer_id: trainerId,
    school_id: schoolId,
    category,
    description,
    status: 'reported',
    current_approval_stage: 'service_provider',
    before_photo_urls: beforePhotoUrls,
    after_photo_urls: [],
    idempotency_key: idempotencyKey,
  }

  if (!isOnline()) {
    await queueOfflineRecord('issue_reports', record)
    return { success: true }
  }

  const { data, error } = await supabase.from('issue_reports').insert(record).select().single()

  if (error) return { success: false, error: error.message }
  return { success: true, data: data as IssueReport }
}

export async function updateIssueStatus(
  issueId: string,
  status: IssueReport['status'],
  actorId: string,
  actorRole: string,
  action: string,
  notes?: string,
  rejectionReason?: string
): Promise<{ success: boolean; error?: string }> {
  // Rejection at any stage requires a mandatory rejection reason
  if (status === 'rejected' && (!rejectionReason || rejectionReason.trim() === '')) {
    return { success: false, error: 'Rejection reason is required.' }
  }

  const supabase = createServerClient()

  const updates: Partial<IssueReport> = { status, updated_at: new Date().toISOString() }

  if (rejectionReason) updates.rejection_reason = rejectionReason

  if (status === 'pending_teacher_approval') updates.current_approval_stage = 'teacher'
  if (status === 'pending_admin_approval') updates.current_approval_stage = 'admin'
  if (status === 'approved') updates.current_approval_stage = null
  if (status === 'rejected') updates.current_approval_stage = null

  // Server-side validation of allowed transitions
  const { data: current } = await supabase
    .from('issue_reports')
    .select('status, current_approval_stage')
    .eq('id', issueId)
    .single()

  if (!current) {
    return { success: false, error: 'Issue not found' }
  }

  const validTransitions: Record<string, IssueReport['status'][]> = {
    reported: ['inspected', 'rejected'],
    inspected: ['resolved', 'rejected'],
    resolved: ['pending_teacher_approval', 'rejected'],
    pending_teacher_approval: ['pending_admin_approval', 'rejected'],
    pending_admin_approval: ['approved', 'rejected'],
  }

  if (!validTransitions[current.status]?.includes(status)) {
    return {
      success: false,
      error: `Invalid transition from ${current.status} to ${status}`,
    }
  }

  const { error } = await supabase.from('issue_reports').update(updates).eq('id', issueId)

  if (error) return { success: false, error: error.message }

  await supabase.from('issue_approval_history').insert({
    issue_report_id: issueId,
    actor_id: actorId,
    actor_role: actorRole,
    action,
    notes,
    rejection_reason: rejectionReason,
  })

  return { success: true }
}

export async function uploadIssuePhotos(
  issueId: string,
  photoUrls: string[],
  type: 'before' | 'after'
): Promise<{ success: boolean; error?: string }> {
  const supabase = createServerClient()

  const field = type === 'before' ? 'before_photo_urls' : 'after_photo_urls'

  const { data: existing } = await supabase
    .from('issue_reports')
    .select(field)
    .eq('id', issueId)
    .single()

  const current = (existing as any)?.[field] ?? []
  const updated = [...current, ...photoUrls]

  const { error } = await supabase
    .from('issue_reports')
    .update({ [field]: updated, updated_at: new Date().toISOString() })
    .eq('id', issueId)

  if (error) return { success: false, error: error.message }
  return { success: true }
}

export async function getIssueReports(schoolId: string, trainerId?: string) {
  const supabase = createServerClient()
  let query = supabase
    .from('issue_reports')
    .select('*, trainer:trainer_id(full_name), sp:service_provider_id(full_name)')
    .eq('school_id', schoolId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })

  if (trainerId) {
    query = query.eq('trainer_id', trainerId)
  }

  const { data, error } = await query
  return { data, error }
}

export async function getIssueApprovalHistory(issueId: string) {
  const supabase = createServerClient()
  const { data, error } = await supabase
    .from('issue_approval_history')
    .select('*, actor:actor_id(full_name, role)')
    .eq('issue_report_id', issueId)
    .order('created_at', { ascending: true })

  return { data, error }
}
