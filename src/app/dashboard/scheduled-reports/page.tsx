import {ScheduledReports} from '@/components/school-summary'
import {ReportEmailPreference} from '@/components/report-email-preference'
export default function Page(){return <div className="space-y-5">{process.env.REPORT_EMAIL_ENABLED==='true'&&<ReportEmailPreference/>}<ScheduledReports/></div>}
