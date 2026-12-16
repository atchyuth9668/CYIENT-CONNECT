'use client'

import { useState, useEffect } from 'react'
import { getStudentsByClass, markStudentAttendance, getStudentAttendance } from '@/actions/student-attendance'
import { getCurrentUser } from '@/lib/auth'
import { UsersRound, Clock, Check, Loader2, Search } from 'lucide-react'

export default function StudentAttendancePage() {
  const [profile, setProfile] = useState<any>(null)
  const [classes, setClasses] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [attendance, setAttendance] = useState<any[]>([])
  const [selectedClass, setSelectedClass] = useState<string>('')
  const [date, setDate] = useState<string>('')

  useEffect(() => {
    setDate(new Date().toISOString().split('T')[0])
  }, [])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ text: '', type: 'info' as 'info' | 'success' | 'error' })

  useEffect(() => {
    loadProfile()
  }, [])

  async function loadProfile() {
    const p = await getCurrentUser()
    setProfile(p)
  }

  async function loadStudents() {
    if (!selectedClass) return
    setLoading(true)
    const { data } = await getStudentsByClass(selectedClass)
    setStudents(data || [])
    setLoading(false)
  }

  async function loadAttendance() {
    if (!selectedClass) return
    const { data } = await getStudentAttendance(profile?.school_id, selectedClass, date)
    setAttendance(data || [])
  }

  useEffect(() => {
    loadStudents()
    loadAttendance()
  }, [selectedClass, date])

  async function handleMarkAttendance(studentId: string, status: string) {
    if (!profile?.school_id || !selectedClass) return
    setLoading(true)
    const { data, error } = await markStudentAttendance(
      profile.school_id,
      selectedClass,
      studentId,
      date,
      status as any,
      profile.id
    )
    setLoading(false)
    if (error) {
      setMessage({ text: error, type: 'error' })
    } else {
      setMessage({ text: 'Attendance marked', type: 'success' })
      loadAttendance()
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Student Attendance</h1>
        <p className="text-gray-600">Mark attendance per class and session</p>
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
        <div className="flex gap-4 mb-6">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">Class</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            >
              <option value="">Select a class</option>
              <option value="grade-1-a">Grade 1 - A</option>
              <option value="grade-1-b">Grade 1 - B</option>
              <option value="grade-2-a">Grade 2 - A</option>
              <option value="grade-2-b">Grade 2 - B</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          </div>
        ) : students.length === 0 ? (
          <p className="text-gray-500 text-center py-8">No students found for this class.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Student</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Roll Number</th>
                  <th className="pb-3 text-left text-sm font-semibold text-gray-600">Status</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const existing = attendance.find((a) => a.student_id === student.id)
                  return (
                    <tr key={student.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 text-gray-800">{student.full_name}</td>
                      <td className="py-3 text-gray-600">{student.roll_number || '-'}</td>
                      <td className="py-3">
                        <div className="flex gap-2">
                          {['present', 'late', 'absent'].map((status) => (
                            <button
                              key={status}
                              onClick={() => handleMarkAttendance(student.id, status)}
                              className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                                existing?.status === status
                                  ? 'bg-indigo-100 text-indigo-700'
                                  : 'bg-white border border-gray-300 text-gray-600 hover:bg-gray-50'
                              }`}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </td>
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
