'use client'

import { useState, useEffect } from 'react'
import { getMonthlyReportData } from '@/actions/reports'
import { getSchools } from '@/actions/attendance'
import {
  FileDown, FileText, BarChart3, Calendar, Users, ShieldCheck, Check, X, Loader2, AlertCircle,
} from 'lucide-react'
import { jsPDF } from 'jspdf'
import ExcelJS from 'exceljs'

interface ReportType {
  title: string
  description: string
  icon: any
  color: string
}

const reportTypes: ReportType[] = [
  {
    title: 'Monthly Attendance Report',
    description: 'Per-school monthly attendance summary',
    icon: Calendar,
    color: 'bg-blue-100 text-blue-600',
  },
  {
    title: 'Trainer Performance Report',
    description: 'Trainer check-in and check-out trends',
    icon: BarChart3,
    color: 'bg-indigo-100 text-indigo-600',
  },
  {
    title: 'Issue Resolution Report',
    description: 'Issue status and approval pipeline',
    icon: ShieldCheck,
    color: 'bg-green-100 text-green-600',
  },
  {
    title: 'Leave Summary Report',
    description: 'Leave requests and approval status',
    icon: Users,
    color: 'bg-orange-100 text-orange-600',
  },
]

export default function ReportsPage() {
  const [schoolId, setSchoolId] = useState('')
  const [month, setMonth] = useState(1)
  const [year, setYear] = useState(2026)
  const [schools, setSchools] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<any>(null)
  const [message, setMessage] = useState({ text: '', type: 'info' as 'info' | 'success' | 'error' })

  useEffect(() => {
    setMonth(new Date().getMonth() + 1)
    setYear(new Date().getFullYear())
  }, [])

  useEffect(() => {
    const load = async () => {
      const { data: s } = await getSchools()
      setSchools(s || [])
    }
    load()
  }, [])

  useEffect(() => {
    const load = async () => {
      if (!schoolId || !month || !year) return
      setLoading(true)
      try {
        const d = await getMonthlyReportData(schoolId, Number(month), Number(year))
        setData(d)
        setMessage({ text: 'Report data loaded', type: 'success' })
      } catch (err: any) {
        setMessage({ text: err.message || 'Failed to load report data', type: 'error' })
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [schoolId, month, year])

  async function handlePDFDownload() {
    if (!data || !schoolId || !month || !year) return
    setLoading(true)
    try {
      const doc = new jsPDF()
      const pageWidth = doc.internal.pageSize.getWidth()
      const centerX = pageWidth / 2

      doc.setFontSize(18)
      doc.setTextColor(40, 40, 40)
      doc.text(`Monthly Report: ${data.school?.name || 'School'}`, centerX, 20, { align: 'center' })
      doc.setFontSize(12)
      doc.text(
        `Period: ${new Date(Number(year), Number(month) - 1, 1).toLocaleString('en-US', { month: 'long' })} ${year}`,
        centerX,
        32,
        { align: 'center' }
      )

      let y = 50
      const addSection = (title: string, rows: string[][], header: string[], startY: number) => {
        doc.setFontSize(14)
        doc.setTextColor(0, 0, 0)
        doc.text(title, 14, startY)
        let curY = startY + 8
        doc.setFontSize(9)
        header.forEach((h, i) => doc.text(h, 14 + i * 45, curY))
        curY += 5
        rows.forEach((row) => {
          row.forEach((cell, i) => doc.text(String(cell), 14 + i * 45, curY))
          curY += 6
        })
        return curY + 8
      }

      y = addSection(
        'Trainer Attendance',
        data.trainerAttendance.map((t: any) => [t.trainer?.full_name || 'Unknown', t.check_in_time ? 'Yes' : 'No', t.status || 'N/A']),
        ['Trainer', 'Check-in', 'Status'],
        y
      )

      y = addSection(
        'Student Attendance',
        data.studentAttendance.map((s: any) => [s.student?.full_name || 'Unknown', s.status || 'N/A']),
        ['Student', 'Status'],
        y
      )

      doc.setFontSize(14)
      doc.text('Summary', 14, y)
      const summary = data.summary
      doc.setFontSize(10)
      const summaryLines = [
        `Trainers checked in: ${summary.trainersCheckedIn || 0}`,
        `Students present: ${summary.studentsPresent || 0}`,
        `Pending leave requests: ${summary.pendingLeave || 0}`,
        `Open issues: ${summary.openIssues || 0}`,
      ]
      summaryLines.forEach((line, i) => {
        doc.text(line, 14, y + 8 + i * 7)
      })

      const pdfBlob = doc.output('blob')
      const url = URL.createObjectURL(pdfBlob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${data.school?.code || 'report'}_monthly_${year}_${month}.pdf`
      a.click()
      URL.revokeObjectURL(url)

      setMessage({ text: 'PDF report generated', type: 'success' })
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to generate PDF', type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  async function handleExcelDownload() {
    if (!data || !schoolId || !month || !year) return
    setLoading(true)
    try {
      const workbook = new ExcelJS.Workbook()
      const worksheet = workbook.addWorksheet('Monthly Report')

      worksheet.addRow([`Monthly Report: ${data.school?.name || 'School'}`])
      worksheet.getRow(1).font = { size: 16, bold: true }
      worksheet.addRow([
        `Period: ${new Date(Number(year), Number(month) - 1, 1).toLocaleString('en-US', { month: 'long' })} ${year}`,
      ])
      worksheet.addRow([])

      worksheet.addRow(['Trainer Attendance'])
      worksheet.getRow(worksheet.lastRow!.number).font = { bold: true, size: 12 }
      worksheet.addRow(['Trainer', 'Check-in', 'Status'])
      data.trainerAttendance.forEach((t: any) => {
        worksheet.addRow([t.trainer?.full_name || 'Unknown', t.check_in_time ? 'Yes' : 'No', t.status || 'N/A'])
      })
      worksheet.addRow([])

      worksheet.addRow(['Student Attendance'])
      worksheet.getRow(worksheet.lastRow!.number).font = { bold: true, size: 12 }
      worksheet.addRow(['Student', 'Status'])
      data.studentAttendance.forEach((s: any) => {
        worksheet.addRow([s.student?.full_name || 'Unknown', s.status || 'N/A'])
      })
      worksheet.addRow([])

      worksheet.addRow(['Summary'])
      worksheet.getRow(worksheet.lastRow!.number).font = { bold: true, size: 12 }
      const summary = data.summary
      worksheet.addRow([`Trainers checked in: ${summary.trainersCheckedIn || 0}`])
      worksheet.addRow([`Students present: ${summary.studentsPresent || 0}`])
      worksheet.addRow([`Pending leave requests: ${summary.pendingLeave || 0}`])
      worksheet.addRow([`Open issues: ${summary.openIssues || 0}`])

      const buffer = await workbook.xlsx.writeBuffer()
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${data.school?.code || 'report'}_monthly_${year}_${month}.xlsx`
      a.click()
      URL.revokeObjectURL(url)

      setMessage({ text: 'Excel report generated', type: 'success' })
    } catch (err: any) {
      setMessage({ text: err.message || 'Failed to generate Excel', type: 'error' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Monthly Reports</h1>
        <p className="text-gray-600">
          Generate PDF and Excel reports per school, per month.
        </p>
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm mb-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Generate Report</h2>
        <form
          className="grid grid-cols-2 gap-4"
          onSubmit={(e) => e.preventDefault()}
        >
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">School</label>
            <select
              value={schoolId}
              onChange={(e) => setSchoolId(e.target.value)}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              required
            >
              <option value="">Select a school</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Month</label>
            <select
              value={String(month)}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              required
            >
              <option value="">Select month</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                <option key={m} value={m}>
                  {new Date(2000, m - 1).toLocaleString('en-US', { month: 'long' })} ({m})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Year</label>
            <select
              value={String(year)}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-full pl-4 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none"
              required
            >
              <option value="">Select year</option>
              {[2024, 2025, 2026].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 text-white py-3 rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-60"
            >
              {loading ? 'Generating...' : 'Load Report Data'}
            </button>
          </div>
        </form>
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
          {message.type === 'success' ? <Check className="w-5 h-5" /> : message.type === 'error' ? <AlertCircle className="w-5 h-5" /> : <BarChart3 className="w-5 h-5" />}
          <span>{message.text}</span>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
        </div>
      ) : schoolId && month && year ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reportTypes.map((report) => (
            <div key={report.title} className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
              <div className={`w-12 h-12 rounded-lg ${report.color} flex items-center justify-center mb-4`}>
                <report.icon className="w-6 h-6" />
              </div>
              <h3 className="font-semibold text-gray-800 mb-2">{report.title}</h3>
              <p className="text-sm text-gray-600 mb-4">{report.description}</p>
              <div className="flex gap-2">
                <button
                  onClick={handlePDFDownload}
                  disabled={!data}
                  className="flex-1 px-3 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 transition-colors disabled:opacity-60"
                >
                  <FileText className="w-4 h-4 mr-2" /> PDF
                </button>
                <button
                  onClick={handleExcelDownload}
                  disabled={!data}
                  className="flex-1 px-3 py-2 bg-green-600 text-white text-sm rounded hover:bg-green-700 transition-colors disabled:opacity-60"
                >
                  <FileDown className="w-4 h-4 mr-2" /> Excel
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-gray-500 text-center py-8">Select a school, month, and year to generate reports.</p>
      )}

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Scheduled Reports</h2>
        <p className="text-gray-600 text-sm">
          Reports are automatically generated on the 1st of each month and emailed to school administrators and management stakeholders.
        </p>
      </div>
    </div>
  )
}
