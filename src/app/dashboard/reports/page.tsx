import { FileDown, FileText, BarChart3, Calendar, Users, ShieldCheck } from 'lucide-react'

const reportTypes = [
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
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Monthly Reports</h1>
        <p className="text-gray-600">Generate PDF and Excel reports per school</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {reportTypes.map((report) => (
          <div key={report.title} className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
            <div className={`w-12 h-12 rounded-lg ${report.color} flex items-center justify-center mb-4`}>
              <report.icon className="w-6 h-6" />
            </div>
            <h3 className="font-semibold text-gray-800 mb-2">{report.title}</h3>
            <p className="text-sm text-gray-600 mb-4">{report.description}</p>
            <div className="flex gap-2">
              <button className="flex-1 px-3 py-2 bg-indigo-600 text-white text-sm rounded hover:bg-indigo-700 transition-colors">
                <FileText className="w-4 h-4 mr-2" /> PDF
              </button>
              <button className="flex-1 px-3 py-2 bg-green-600 text-white text-sm rounded hover:bg-green-700 transition-colors">
                <FileDown className="w-4 h-4 mr-2" /> Excel
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white p-6 rounded-lg border border-gray-200 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Scheduled Reports</h2>
        <p className="text-gray-600 text-sm">
          Reports are automatically generated on the 1st of each month and emailed to school administrators and management stakeholders.
        </p>
      </div>
    </div>
  )
}
