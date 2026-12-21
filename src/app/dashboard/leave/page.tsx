'use client'

import { useState, useEffect } from 'react'
import { submitLeaveRequest, approveLeaveRequest, getLeaveRequests } from '@/actions/leave'
import { useStaff } from '@/components/staff-context'
import { Calendar, Loader2, Check, Clock } from 'lucide-react'

export default function LeaveRequestsPage() {
  const profile = useStaff()
  const [requests, setRequests] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState({ text: '', type: 'info' as 'info' | 'success' | 'error' })

  useEffect(() => { void loadRequests() }, [])
  async function loadRequests() {
    setLoading(true)
    try {
      const {data,error}=await getLeaveRequests(profile.role==='admin'?undefined:profile.school_id||undefined)
      if(error) throw new Error(error.message)
      setRequests(data||[])
    } catch(e) { setMessage({text:e instanceof Error?e.message:String(e),type:'error'}) }
    finally {setLoading(false)}
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!profile.school_id || profile.role !== 'trainer') return
    setLoading(true)
    try {
      const result = await submitLeaveRequest(profile.id,profile.school_id,startDate,endDate,reason)
      if(!result.success) throw new Error(result.error)
      setMessage({text:'Leave request submitted',type:'success'})
      setStartDate('');setEndDate('');setReason('')
      await loadRequests()
    } catch(e) {setMessage({text:e instanceof Error?e.message:String(e),type:'error'})}
    finally {setLoading(false)}
  }
  async function handleAction(id:string,approve:boolean,rejectionReason?:string) {
    setLoading(true)
    try {
      const r=await approveLeaveRequest(id,profile.id,!approve,rejectionReason)
      if(!r.success)throw new Error(r.error)
      setMessage({text:approve?'Leave approved':'Leave rejected',type:'success'})
      await loadRequests()
    }catch(e){setMessage({text:e instanceof Error?e.message:String(e),type:'error'})}
    finally{setLoading(false)}
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-yellow-100 text-yellow-700'
      case 'approved': return 'bg-green-100 text-green-700'
      case 'rejected': return 'bg-red-100 text-red-700'
      default: return 'bg-gray-100 text-gray-600'
    }
  }

  if(profile.role==='service_provider') return <p>Trainer or administrator access required.</p>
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

      {profile.role === 'trainer' && <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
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
      </div>}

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
                    <td className="py-3 text-gray-800">{req.trainer?.full_name || 'Trainer'}<p className="text-xs text-slate-500">{req.school?.name}</p></td>
                    <td className="py-3 text-gray-600">{req.start_date} to {req.end_date}</td>
                    <td className="py-3 text-gray-600">{req.reason}</td>
                    <td className="py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor(req.status)}`}>
                        {req.status}
                      </span>
                    </td>
                    <td className="py-3">
                      {profile.role==='admin' && req.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            disabled={loading} onClick={() => handleAction(req.id, true)}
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
