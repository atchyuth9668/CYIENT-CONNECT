'use client'

import { useState, useEffect } from 'react'
import { submitIssueReport, getIssueReports, updateIssueStatus } from '@/actions/issues'
import { getCurrentUser } from '@/lib/auth'
import { ShieldAlert, Loader2, Check, Clock, AlertTriangle } from 'lucide-react'

interface NextStep {
  label: string
  targetStatus: any
  action: string
  role: string
}

const NEXT_STEP: Record<string, NextStep> = {
  reported: { label: 'Inspect', targetStatus: 'inspected', action: 'inspected', role: 'service_provider' },
  inspected: { label: 'Resolve', targetStatus: 'resolved', action: 'resolved', role: 'service_provider' },
  resolved: { label: 'Review & Approve', targetStatus: 'pending_teacher_approval', action: 'approved', role: 'trainer' },
  pending_teacher_approval: { label: 'Admin Review', targetStatus: 'pending_admin_approval', action: 'approved', role: 'admin' },
  pending_admin_approval: { label: 'Approve Final', targetStatus: 'approved', action: 'approved', role: 'admin' },
}

export default function IssueReportsPage() {
  const [profile, setProfile] = useState<any>(null)
  const [reports, setReports] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [beforePhotos, setBeforePhotos] = useState<string[]>([])
  const [message, setMessage] = useState({ text: '', type: 'info' as 'info' | 'success' | 'error' })

  useEffect(() => {
    loadProfile()
  }, [])

  async function loadProfile() {
    const p = await getCurrentUser()
    setProfile(p)
    if (p?.school_id) {
      loadReports(p.school_id)
    }
  }

  async function loadReports(schoolId: string) {
    setLoading(true)
    const { data } = await getIssueReports(schoolId)
    setReports(data || [])
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!profile?.school_id) return
    setLoading(true)
    const { error } = await submitIssueReport(
      profile.id,
      profile.school_id,
      category,
      description,
      beforePhotos
    )
    setLoading(false)
    if (error) {
      setMessage({ text: error, type: 'error' })
    } else {
      setMessage({ text: 'Issue reported successfully', type: 'success' })
      setCategory('')
      setDescription('')
      setBeforePhotos([])
      if (profile.school_id) loadReports(profile.school_id)
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files
    if (!files) return
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const url = URL.createObjectURL(file)
      setBeforePhotos((prev) => [...prev, url])
    }
  }

  async function handleNextStep(r: any) {
    if (!profile) return
    const step = NEXT_STEP[r.status]
    if (!step || profile.role !== step.role) return
    const { error } = await updateIssueStatus(
      r.id,
      step.targetStatus,
      profile.id,
      profile.role,
      step.action
    )
    if (error) {
      setMessage({ text: error, type: 'error' })
    } else {
      setMessage({ text: `Issue ${step.action}d successfully`, type: 'success' })
      if (profile.school_id) loadReports(profile.school_id)
    }
  }

  async function handleReject(r: any) {
    if (!profile) return
    const reason = window.prompt('Rejection reason (required):')
    if (reason === null) return
    if (reason.trim() === '') {
      setMessage({ text: 'Rejection reason is required.', type: 'error' })
      return
    }
    const { error } = await updateIssueStatus(
      r.id,
      'rejected',
      profile.id,
      profile.role,
      'rejected',
      undefined,
      reason
    )
    if (error) {
      setMessage({ text: error, type: 'error' })
    } else {
      setMessage({ text: 'Issue rejected', type: 'success' })
      if (profile.school_id) loadReports(profile.school_id)
    }
  }

  const validTransitions: Record<string, string[]> = {
    reported: ['inspected', 'rejected'],
    inspected: ['resolved', 'rejected'],
    resolved: ['pending_teacher_approval', 'rejected'],
    pending_teacher_approval: ['pending_admin_approval', 'rejected'],
    pending_admin_approval: ['approved', 'rejected'],
  }

  const canReject = (status: string) => {
    return validTransitions[status]?.includes('rejected') ?? false
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'reported': return 'bg-blue-100 text-blue-700'
      case 'inspected': return 'bg-yellow-100 text-yellow-700'
      case 'resolved': return 'bg-green-100 text-green-700'
      case 'pending_teacher_approval': return 'bg-orange-100 text-orange-700'
      case 'pending_admin_approval': return 'bg-indigo-100 text-indigo-700'
      case 'approved': return 'bg-emerald-100 text-emerald-700'
      case 'rejected': return 'bg-red-100 text-red-700'
      default: return 'bg-gray-100 text-gray-600'
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Issue Reports</h1>
        <p className="text-gray-600">Report and track issues with multi-step approval</p>
      </div>

      {message.text && (
        <div
          className={`p-4 rounded-lg flex items-center gap-3 ${
            message.type === 'success'
              ? 'bg-green-50 border border-green-200 text-green-700'
              : message.type === 'error'
                ? 'bg-red-50 border border-red-200 text-red-700'
                : 'bg-blue-50 border border-blue-200 text-blue-700'
          }`}
        >
          {message.type === 'success' ? <Check className="w-5 h-5" /> : message.type === 'error' ? <AlertTriangle className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          <span>{message.text}</span>
        </div>
      )}

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Report New Issue</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value="">Select category</option>
              <option value="equipment">Equipment Failure</option>
              <option value="infrastructure">Infrastructure</option>
              <option value="safety">Safety Concern</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
            <textarea
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="Describe the issue..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Before Photos</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handlePhotoUpload}
              className="w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
            />
            {beforePhotos.length > 0 && (
              <p className="text-xs text-gray-500 mt-1">{beforePhotos.length} photo(s) attached</p>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />} Submit Report
          </button>
        </form>
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">All Issue Reports</h2>
        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          </div>
        ) : reports.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No issue reports found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Trainer</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Category</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Status</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Next Step</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Action</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Created</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => {
                  const step = NEXT_STEP[r.status]
                  const canSeeStep = step && profile && profile.role === step.role
                  return (
                    <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 text-gray-800">{r.trainer?.full_name || 'Unknown'}</td>
                      <td className="py-3 text-gray-600">{r.category}</td>
                      <td className="py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor(r.status)}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3 text-gray-600">
                        {step ? step.label : '—'}
                      </td>
                      <td className="py-3">
                        <div className="flex gap-2">
                          {canSeeStep && (
                            <button
                              onClick={() => handleNextStep(r)}
                              className="px-3 py-1 text-xs bg-indigo-100 text-indigo-700 rounded hover:bg-indigo-200"
                            >
                              {step.label}
                            </button>
                          )}
                          {canReject(r.status) && (
                            <button
                              onClick={() => handleReject(r)}
                              className="px-3 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200"
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 text-gray-600">{new Date(r.created_at).toLocaleDateString()}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
