export type Role = 'admin' | 'trainer' | 'service_provider' | 'school_coordinator' | 'regional_manager'

export type AttendanceStatus = 'present' | 'late' | 'absent'

export type LeaveStatus = 'pending' | 'approved' | 'rejected'

export type IssueStatus =
  | 'reported'
  | 'inspected'
  | 'resolved'
  | 'pending_teacher_approval'
  | 'pending_admin_approval'
  | 'approved'
  | 'rejected'

export type ApprovalAction =
  | 'submitted'
  | 'inspected'
  | 'resolved'
  | 'approved'
  | 'rejected'
  | 'returned'

export interface School {
  id: string
  name: string
  code: string
  city?: string | null
  region?: string | null
  maps_url?: string | null
  address?: string | null
  latitude: number
  longitude: number
  geofence_radius_meters: number
  max_gps_accuracy_meters: number
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface StaffProfile {
  must_change_password?: boolean
  id: string
  user_id?: string | null
  school_id: string | null
  role: Role
  full_name: string
  email?: string | null
  phone?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface ClassRow {
  id: string
  school_id: string
  name: string
  grade?: string | null
  section?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface Student {
  id: string
  school_id: string
  class_id?: string | null
  full_name: string
  roll_number?: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface TrainerAttendance {
  id: string
  trainer_id: string
  school_id: string
  check_in_time?: string | null
  check_out_time?: string | null
  check_in_latitude?: number | null
  check_in_longitude?: number | null
  check_in_distance_meters?: number | null
  attendance_date?: string
  check_out_latitude?: number | null
  check_out_longitude?: number | null
  check_out_distance_meters?: number | null
  check_out_accuracy_meters?: number | null
  status: AttendanceStatus
  geofence_violation: boolean
  gps_permission_denied: boolean
  mock_location_suspected: boolean
  gps_accuracy_meters?: number | null
  is_mock_location: boolean
  idempotency_key: string
  synced_at?: string | null
  created_at: string
  updated_at: string
}

export interface StudentAttendance {
  id: string
  school_id: string
  class_id: string
  student_id: string
  attendance_date: string
  status: AttendanceStatus
  marked_by?: string | null
  marked_at: string
  idempotency_key: string
  synced_at?: string | null
  created_at: string
  updated_at: string
}

export interface LeaveRequest {
  id: string
  trainer_id: string
  school_id: string
  start_date: string
  end_date: string
  reason: string
  status: LeaveStatus
  approved_by?: string | null
  approved_at?: string | null
  rejection_reason?: string | null
  idempotency_key: string
  synced_at?: string | null
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface IssueReport {
  id: string
  trainer_id: string
  school_id: string
  service_provider_id?: string | null
  assigned_provider_id?: string | null
  priority?: 'low' | 'normal' | 'high' | 'urgent'
  due_on?: string | null
  category: string
  description: string
  status: IssueStatus
  current_approval_stage?: string | null
  before_photo_urls: string[]
  after_photo_urls: string[]
  rejection_reason?: string | null
  idempotency_key: string
  synced_at?: string | null
  created_at: string
  updated_at: string
  deleted_at?: string | null
}

export interface IssueApprovalHistory {
  id: string
  issue_report_id: string
  actor_id?: string | null
  actor_role: Role
  action: ApprovalAction
  notes?: string | null
  rejection_reason?: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  table_name: string
  record_id: string
  action: 'insert' | 'update' | 'delete'
  actor_id?: string | null
  actor_role?: Role | null
  old_values?: Record<string, unknown> | null
  new_values?: Record<string, unknown> | null
  created_at: string
}

export interface ServiceProviderAssignment {
  id: string
  service_provider_id: string
  school_id: string
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      schools: { Row: School; Insert: Omit<School, 'id' | 'created_at' | 'updated_at'>; Update: Partial<School> }
      staff_profiles: { Row: StaffProfile; Insert: Omit<StaffProfile, 'id' | 'created_at' | 'updated_at'>; Update: Partial<StaffProfile> }
      classes: { Row: ClassRow; Insert: Omit<ClassRow, 'id' | 'created_at' | 'updated_at'>; Update: Partial<ClassRow> }
      students: { Row: Student; Insert: Omit<Student, 'id' | 'created_at' | 'updated_at'>; Update: Partial<Student> }
      trainer_attendance: { Row: TrainerAttendance; Insert: Omit<TrainerAttendance, 'id' | 'created_at' | 'updated_at'>; Update: Partial<TrainerAttendance> }
      student_attendance: { Row: StudentAttendance; Insert: Omit<StudentAttendance, 'id' | 'created_at' | 'updated_at' | 'marked_at'>; Update: Partial<StudentAttendance> }
      leave_requests: { Row: LeaveRequest; Insert: Omit<LeaveRequest, 'id' | 'created_at' | 'updated_at'>; Update: Partial<LeaveRequest> }
      issue_reports: { Row: IssueReport; Insert: Omit<IssueReport, 'id' | 'created_at' | 'updated_at'>; Update: Partial<IssueReport> }
      issue_approval_history: { Row: IssueApprovalHistory; Insert: Omit<IssueApprovalHistory, 'id' | 'created_at'>; Update: Partial<IssueApprovalHistory> }
      audit_log: { Row: AuditLog; Insert: Omit<AuditLog, 'id' | 'created_at'>; Update: Partial<AuditLog> }
      service_provider_assignments: { Row: ServiceProviderAssignment; Insert: Omit<ServiceProviderAssignment, 'id' | 'created_at'>; Update: Partial<ServiceProviderAssignment> }
    }
  }
}

export interface TrainerAssignment {
  id: string
  school_id: string
  trainer_id: string
  started_on: string
  ended_on: string | null
  start_source: 'recorded' | 'confirmed' | 'legacy_profile' | 'legacy_activity'
  end_reason: string | null
  notes: string | null
  trainer: { id: string; full_name: string; phone: string | null; email: string | null; is_active: boolean; deleted_at: string | null; school_id: string | null }
}
