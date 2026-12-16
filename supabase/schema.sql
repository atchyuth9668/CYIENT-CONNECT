-- STEM ROBO / Sent Foundation Robotics Training Management
-- Supabase Schema - 50 schools, 5-year scalability

-- Enable extensions
create extension if not exists pgcrypto;

-- ============================================
-- CORE TABLES
-- ============================================

create table if not exists schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null unique,
  city text,
  address text,
  latitude double precision not null,
  longitude double precision not null,
  geofence_radius_meters integer not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists staff_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  school_id uuid references schools(id) on delete set null,
  role text not null check (role in ('admin', 'trainer', 'service_provider')),
  full_name text not null,
  email text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique(user_id)
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  name text not null,
  grade text,
  section text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  class_id uuid references classes(id) on delete set null,
  full_name text not null,
  roll_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ============================================
-- ATTENDANCE (Trainer)
-- ============================================

create table if not exists trainer_attendance (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references staff_profiles(id) on delete cascade,
  school_id uuid references schools(id) on delete cascade,
  check_in_time timestamptz,
  check_out_time timestamptz,
  check_in_latitude double precision,
  check_in_longitude double precision,
  check_in_distance_meters double precision,
  status text not null check (status in ('present', 'late', 'absent')) default 'absent',
  geofence_violation boolean not null default false,
  gps_permission_denied boolean not null default false,
  mock_location_suspected boolean not null default false,
  gps_accuracy_meters double precision,
  is_mock_location boolean not null default false,
  idempotency_key text not null unique,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================
-- STUDENT ATTENDANCE
-- ============================================

create table if not exists student_attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references schools(id) on delete cascade,
  class_id uuid references classes(id) on delete cascade,
  student_id uuid references students(id) on delete cascade,
  attendance_date date not null,
  status text not null check (status in ('present', 'late', 'absent')) default 'absent',
  marked_by uuid references staff_profiles(id) on delete set null,
  marked_at timestamptz not null default now(),
  idempotency_key text not null unique,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(school_id, class_id, student_id, attendance_date)
);

-- ============================================
-- LEAVE REQUESTS
-- ============================================

create table if not exists leave_requests (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references staff_profiles(id) on delete cascade,
  school_id uuid references schools(id) on delete cascade,
  start_date date not null,
  end_date date not null,
  reason text not null,
  status text not null check (status in ('pending', 'approved', 'rejected')) default 'pending',
  approved_by uuid references staff_profiles(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  idempotency_key text not null unique,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ============================================
-- ISSUE REPORTS & APPROVAL FLOW
-- ============================================

create table if not exists issue_reports (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references staff_profiles(id) on delete cascade,
  school_id uuid references schools(id) on delete cascade,
  service_provider_id uuid references staff_profiles(id) on delete set null,
  category text not null,
  description text not null,
  status text not null check (status in (
    'reported',
    'inspected',
    'resolved',
    'pending_teacher_approval',
    'pending_admin_approval',
    'approved',
    'rejected'
  )) default 'reported',
  current_approval_stage text check (current_approval_stage in ('service_provider', 'teacher', 'admin')),
  before_photo_urls text[] default '{}',
  after_photo_urls text[] default '{}',
  rejection_reason text,
  idempotency_key text not null unique,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists issue_approval_history (
  id uuid primary key default gen_random_uuid(),
  issue_report_id uuid references issue_reports(id) on delete cascade,
  actor_id uuid references staff_profiles(id) on delete set null,
  actor_role text not null check (actor_role in ('admin', 'trainer', 'service_provider')),
  action text not null check (action in ('submitted', 'inspected', 'resolved', 'approved', 'rejected', 'returned')),
  notes text,
  rejection_reason text,
  created_at timestamptz not null default now()
);

-- ============================================
-- AUDIT LOG
-- ============================================

create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  actor_id uuid references staff_profiles(id) on delete set null,
  actor_role text check (actor_role in ('admin', 'trainer', 'service_provider')),
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

-- ============================================
-- SERVICE PROVIDER ASSIGNMENTS
-- ============================================

create table if not exists service_provider_assignments (
  id uuid primary key default gen_random_uuid(),
  service_provider_id uuid references staff_profiles(id) on delete cascade,
  school_id uuid references schools(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(service_provider_id, school_id)
);

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================

alter table schools enable row level security;
alter table staff_profiles enable row level security;
alter table classes enable row level security;
alter table students enable row level security;
alter table trainer_attendance enable row level security;
alter table student_attendance enable row level security;
alter table leave_requests enable row level security;
alter table issue_reports enable row level security;
alter table issue_approval_history enable row level security;
alter table audit_log enable row level security;
alter table service_provider_assignments enable row level security;

-- Schools: admins see all schools, trainers/SP see their own school
drop policy if exists "schools_select_all" on schools;
create policy "schools_select_all" on schools for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = schools.id
      and sp.deleted_at is null
    )
  );

drop policy if exists "schools_insert_admin" on schools;
create policy "schools_insert_admin" on schools for insert
  with check (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
  );

drop policy if exists "schools_update_admin" on schools;
create policy "schools_update_admin" on schools for update
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
  );

-- Staff profiles: admins see all, others see their own school
drop policy if exists "staff_profiles_select_all" on staff_profiles;
create policy "staff_profiles_select_all" on staff_profiles for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or (
      staff_profiles.id = (
        select id from staff_profiles where user_id = auth.uid() limit 1
      )
      and staff_profiles.deleted_at is null
    )
  );

drop policy if exists "staff_profiles_insert_admin" on staff_profiles;
create policy "staff_profiles_insert_admin" on staff_profiles for insert
  with check (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
  );

-- Classes: admins see all, others see their own school
drop policy if exists "classes_select_all" on classes;
create policy "classes_select_all" on classes for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = classes.school_id
      and sp.deleted_at is null
    )
  );

drop policy if exists "classes_insert_admin_trainer" on classes;
create policy "classes_insert_admin_trainer" on classes for insert
  with check (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.deleted_at is null
      and (
        sp.role = 'admin'
        or (sp.role = 'trainer' and sp.school_id = classes.school_id)
      )
    )
  );

-- Students: admins see all, others see their own school
drop policy if exists "students_select_all" on students;
create policy "students_select_all" on students for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = students.school_id
      and sp.deleted_at is null
    )
  );

drop policy if exists "students_insert_admin_trainer" on students;
create policy "students_insert_admin_trainer" on students for insert
  with check (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.deleted_at is null
      and (
        sp.role = 'admin'
        or (sp.role = 'trainer' and sp.school_id = students.school_id)
      )
    )
  );

-- Trainer attendance: admins see all, others see their own school
drop policy if exists "trainer_attendance_select_all" on trainer_attendance;
create policy "trainer_attendance_select_all" on trainer_attendance for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = trainer_attendance.school_id
      and sp.deleted_at is null
    )
  );

drop policy if exists "trainer_attendance_insert_own" on trainer_attendance;
create policy "trainer_attendance_insert_own" on trainer_attendance for insert
  with check (
    auth.uid() = (
      select user_id from staff_profiles where id = trainer_attendance.trainer_id
    )
  );

drop policy if exists "trainer_attendance_update_admin" on trainer_attendance;
create policy "trainer_attendance_update_admin" on trainer_attendance for update
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
  );

-- Student attendance: admins see all, others see their own school
drop policy if exists "student_attendance_select_all" on student_attendance;
create policy "student_attendance_select_all" on student_attendance for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = student_attendance.school_id
      and sp.deleted_at is null
    )
  );

drop policy if exists "student_attendance_insert_trainer_admin" on student_attendance;
create policy "student_attendance_insert_trainer_admin" on student_attendance for insert
  with check (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.deleted_at is null
      and (
        sp.role = 'admin'
        or (sp.role = 'trainer' and sp.school_id = student_attendance.school_id)
      )
    )
  );

-- Leave requests: admins see all, others see their own school
drop policy if exists "leave_requests_select_all" on leave_requests;
create policy "leave_requests_select_all" on leave_requests for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = leave_requests.school_id
      and sp.deleted_at is null
    )
  );

drop policy if exists "leave_requests_insert_own" on leave_requests;
create policy "leave_requests_insert_own" on leave_requests for insert
  with check (
    auth.uid() = (
      select user_id from staff_profiles where id = leave_requests.trainer_id
    )
  );

drop policy if exists "leave_requests_update_admin" on leave_requests;
create policy "leave_requests_update_admin" on leave_requests for update
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
  );

-- Issue reports: admins see all, others see their own school
drop policy if exists "issue_reports_select_all" on issue_reports;
create policy "issue_reports_select_all" on issue_reports for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = issue_reports.school_id
      and sp.deleted_at is null
    )
  );

drop policy if exists "issue_reports_insert_own" on issue_reports;
create policy "issue_reports_insert_own" on issue_reports for insert
  with check (
    auth.uid() = (
      select user_id from staff_profiles where id = issue_reports.trainer_id
    )
  );

drop policy if exists "issue_reports_update_involved" on issue_reports;
create policy "issue_reports_update_involved" on issue_reports for update
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.deleted_at is null
      and (
        sp.role = 'admin'
        or sp.id = issue_reports.trainer_id
        or sp.id = issue_reports.service_provider_id
      )
    )
  );

-- Issue approval history: admins see all, others see their own school
drop policy if exists "issue_approval_history_select_all" on issue_approval_history;
create policy "issue_approval_history_select_all" on issue_approval_history for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id in (
        select school_id from issue_reports where id = issue_approval_history.issue_report_id
      )
      and sp.deleted_at is null
    )
  );

drop policy if exists "issue_approval_history_insert_involved" on issue_approval_history;
create policy "issue_approval_history_insert_involved" on issue_approval_history for insert
  with check (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.deleted_at is null
    )
  );

-- Service provider assignments: admins see all, others see their own school
drop policy if exists "service_provider_assignments_select_all" on service_provider_assignments;
create policy "service_provider_assignments_select_all" on service_provider_assignments for select
  using (
    exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.role = 'admin'
      and sp.deleted_at is null
    )
    or exists (
      select 1 from staff_profiles sp
      where sp.user_id = auth.uid()
      and sp.school_id = service_provider_assignments.school_id
      and sp.deleted_at is null
    )
  );

-- ============================================
-- INDEXES FOR SCALABILITY (5-year, 50 schools)
-- ============================================

create index if not exists idx_trainer_attendance_trainer_id on trainer_attendance(trainer_id);
create index if not exists idx_trainer_attendance_school_id on trainer_attendance(school_id);
create index if not exists idx_trainer_attendance_check_in_time on trainer_attendance(check_in_time);
create index if not exists idx_trainer_attendance_idempotency on trainer_attendance(idempotency_key);

create index if not exists idx_student_attendance_school_date on student_attendance(school_id, attendance_date);
create index if not exists idx_student_attendance_class_date on student_attendance(class_id, attendance_date);
create index if not exists idx_student_attendance_student on student_attendance(student_id);
create index if not exists idx_student_attendance_idempotency on student_attendance(idempotency_key);

create index if not exists idx_leave_requests_trainer_id on leave_requests(trainer_id);
create index if not exists idx_leave_requests_school_id on leave_requests(school_id);
create index if not exists idx_leave_requests_status on leave_requests(status);
create index if not exists idx_leave_requests_idempotency on leave_requests(idempotency_key);

create index if not exists idx_issue_reports_trainer_id on issue_reports(trainer_id);
create index if not exists idx_issue_reports_school_id on issue_reports(school_id);
create index if not exists idx_issue_reports_status on issue_reports(status);
create index if not exists idx_issue_reports_service_provider on issue_reports(service_provider_id);
create index if not exists idx_issue_reports_idempotency on issue_reports(idempotency_key);

create index if not exists idx_issue_approval_history_issue_id on issue_approval_history(issue_report_id);
create index if not exists idx_issue_approval_history_actor on issue_approval_history(actor_id);

create index if not exists idx_audit_log_table_record on audit_log(table_name, record_id);
create index if not exists idx_audit_log_created_at on audit_log(created_at);

create index if not exists idx_students_school_class on students(school_id, class_id);
create index if not exists idx_classes_school on classes(school_id);

-- Soft delete indexes
create index if not exists idx_schools_deleted_at on schools(deleted_at);
create index if not exists idx_staff_profiles_deleted_at on staff_profiles(deleted_at);
create index if not exists idx_classes_deleted_at on classes(deleted_at);
create index if not exists idx_students_deleted_at on students(deleted_at);
create index if not exists idx_leave_requests_deleted_at on leave_requests(deleted_at);
create index if not exists idx_issue_reports_deleted_at on issue_reports(deleted_at);

-- ============================================
-- AUDIT TRIGGERS
-- ============================================

create or replace function public.audit_trigger_func()
returns trigger language plpgsql as $$
declare
  old_row record;
  new_row record;
begin
  if (tg_op = 'delete') then
    old_row := old;
    insert into audit_log (table_name, record_id, action, actor_id, old_values, new_values)
    values (tg_table_name, old_row.id, 'delete',
            nullif(current_setting('app.current_user_id', true), '')::uuid,
            to_jsonb(old_row), null);
    return old_row;
  elsif (tg_op = 'update') then
    old_row := old;
    new_row := new;
    insert into audit_log (table_name, record_id, action, actor_id, old_values, new_values)
    values (tg_table_name, new_row.id, 'update',
            nullif(current_setting('app.current_user_id', true), '')::uuid,
            to_jsonb(old_row), to_jsonb(new_row));
    return new_row;
  elsif (tg_op = 'insert') then
    new_row := new;
    insert into audit_log (table_name, record_id, action, actor_id, old_values, new_values)
    values (tg_table_name, new_row.id, 'insert',
            nullif(current_setting('app.current_user_id', true), '')::uuid,
            null, to_jsonb(new_row));
    return new_row;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_audit_schools on schools;
create trigger trg_audit_schools after insert or update or delete on schools
  for each row execute function public.audit_trigger_func();
drop trigger if exists trg_audit_trainer_attendance on trainer_attendance;
create trigger trg_audit_trainer_attendance after insert or update or delete on trainer_attendance
  for each row execute function public.audit_trigger_func();
drop trigger if exists trg_audit_leave_requests on leave_requests;
create trigger trg_audit_leave_requests after insert or update or delete on leave_requests
  for each row execute function public.audit_trigger_func();
drop trigger if exists trg_audit_issue_reports on issue_reports;
create trigger trg_audit_issue_reports after insert or update or delete on issue_reports
  for each row execute function public.audit_trigger_func();
drop trigger if exists trg_audit_student_attendance on student_attendance;
create trigger trg_audit_student_attendance after insert or update or delete on student_attendance
  for each row execute function public.audit_trigger_func();

-- ============================================
-- UPDATED_AT TRIGGERS
-- ============================================

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_updated_at_schools on schools;
create trigger trg_updated_at_schools before update on schools for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_staff_profiles on staff_profiles;
create trigger trg_updated_at_staff_profiles before update on staff_profiles for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_classes on classes;
create trigger trg_updated_at_classes before update on classes for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_students on students;
create trigger trg_updated_at_students before update on students for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_trainer_attendance on trainer_attendance;
create trigger trg_updated_at_trainer_attendance before update on trainer_attendance for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_student_attendance on student_attendance;
create trigger trg_updated_at_student_attendance before update on student_attendance for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_leave_requests on leave_requests;
create trigger trg_updated_at_leave_requests before update on leave_requests for each row execute function public.set_updated_at();
drop trigger if exists trg_updated_at_issue_reports on issue_reports;
create trigger trg_updated_at_issue_reports before update on issue_reports for each row execute function public.set_updated_at();
