'use client'

import { useState, useEffect } from 'react'
import { submitLeaveRequest, approveLeaveRequest, getLeaveRequests } from '@/actions/leave'
import { getCurrentUser } from '@/lib/auth'
import { Calendar, Loader2, Check, Clock } from 'lucide-react'

export default function LeaveRequestsPage() {
  const [profile, setProfile] = useState<any>(null)
  const [requests, setRequests] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState({ text: '', type: 'info' as 'info' | 'success' | 'error' })

  useEffect(() => {
    loadProfile()
  }, [])

  async function loadProfile() {
    const p = await getCurrentUser()
    setProfile(p)
    if (p?.school_id) {
      loadRequests(p.school_id)
    }
  }

  async function loadRequests(schoolId: string) {
    setLoading(true)
    const { data } = await getLeaveRequests(schoolId)
    setRequests(data || [])
    setLoading(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!profile?.school_id) return
    setLoading(true)
    const { error } = await submitLeaveRequest(
      profile.id,
      profile.school_id,
      startDate,
      endDate,
      reason
    )
    setLoading(false)
    if (error) {
      setMessage({ text: error, type: 'error' })
    } else {
      setMessage({ text: 'Leave request submitted', type: 'success' })
      setStartDate('')
      setEndDate('')
      setReason('')
      if (profile.school_id) loadRequests(profile.school_id)
    }
  }

  async function handleAction(id: string, approve: boolean, rejectionReason?: string) {
    const { error } = await approveLeaveRequest(id, profile?.id || '', !approve, rejectionReason)
    if (error) {
      setMessage({ text: error, type: 'error' })
    } else {
      setMessage({ text: `Leave ${approve ? 'approved' : 'rejected'}`, type: 'success' })
      if (profile?.school_id) loadRequests(profile.school_id)
    }
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-700'
      case 'approved': return 'bg-green-100 text-green-700'
      case 'rejected': return 'bg-red-100 text-red-700'
      default: return 'bg-gray-100 text-gray-600'
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Leave Requests</h1>
        <p className="text-gray-600">Submit and manage leave requests</p>
      </div>

      {message.text && (
        <div
          className={`p-4 rounded-lg flex items-center gap-3 ${
            message.type === 'success'
              ? 'bg-green-50 border border-green-200 text-green-700'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}
        >
          {message.type === 'success' ? <Check className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
          <span>{message.text}</span>
        </div>
      )}

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Submit Leave Request</h2>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-sm font-medium text-gray-700 mb-2">Reason</label>
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              placeholder="Reason for leave"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-60 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />} Submit
          </button>
        </form>
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">All Leave Requests</h2>
        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          </div>
        ) : requests.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No leave requests found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Trainer</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Period</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Reason</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Status</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((req) => (
                  <tr key={req.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-3 text-gray-800">{req.trainer?.full_name || 'Unknown'}</td>
                    <td className="py-3 text-gray-600">{req.start_date} to {req.end_date}</td>
                    <td className="py-3 text-gray-600">{req.reason}</td>
                    <td className="py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor(req.status)}`}>
                        {req.status}
                      </span>
                    </td>
                    <td className="py-3">
                      {req.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleAction(req.id, true)}
                            className="px-3 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => {
                              const reason = window.prompt('Rejection reason (required):')
                              if (reason !== null && reason.trim() === '') {
                                setMessage({ text: 'Rejection reason is required.', type: 'error' })
                                return
                              }
                              if (reason) handleAction(req.id, false, reason)
                            }}
                            className="px-3 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
