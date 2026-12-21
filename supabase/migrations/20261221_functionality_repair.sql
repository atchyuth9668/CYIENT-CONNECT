-- Apply after schema.sql. Non-destructive and re-runnable. Run as the Supabase SQL editor owner.
begin;
alter table public.schools add column if not exists maps_url text;

-- This project uses opt-in Data API exposure. Grant only the operations needed by
-- the application; RLS determines which rows signed-in users can access.
revoke all privileges on public.schools, public.staff_profiles, public.classes,
  public.students, public.trainer_attendance, public.student_attendance,
  public.leave_requests, public.issue_reports, public.issue_approval_history,
  public.audit_log, public.service_provider_assignments from public, anon, authenticated;
grant select, insert, update on public.schools, public.staff_profiles, public.classes,
  public.students, public.trainer_attendance, public.student_attendance, public.leave_requests to authenticated;
grant select, insert on public.issue_reports to authenticated;
grant select on public.issue_approval_history, public.service_provider_assignments to authenticated;

-- Internal RLS lookups and controlled writes must not be exposed as REST RPCs.
create schema if not exists cyient_private;
revoke all on schema cyient_private from public, anon, authenticated;
grant usage on schema cyient_private to authenticated;


-- Resolve the signed-in staff member outside RLS to avoid the recursive staff_profiles policy.
create or replace function cyient_private.current_staff_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.staff_profiles where user_id = (select auth.uid()) and is_active and deleted_at is null limit 1
$$;
create or replace function cyient_private.current_staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.staff_profiles where user_id = (select auth.uid()) and is_active and deleted_at is null limit 1
$$;
create or replace function cyient_private.current_staff_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select school_id from public.staff_profiles where user_id = (select auth.uid()) and is_active and deleted_at is null limit 1
$$;
create or replace function cyient_private.can_access_school(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cyient_private.current_staff_role() = 'admin' or cyient_private.current_staff_school() = target
    or (cyient_private.current_staff_role() = 'service_provider' and exists (
      select 1 from public.service_provider_assignments a where a.school_id = target and a.service_provider_id = cyient_private.current_staff_id()
    )), false)
$$;
create or replace function cyient_private.can_manage_roster(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cyient_private.current_staff_role() = 'admin' or
    (cyient_private.current_staff_role() = 'trainer' and cyient_private.current_staff_school() = target), false)
$$;
revoke all on function cyient_private.current_staff_id(), cyient_private.current_staff_role(), cyient_private.current_staff_school(), cyient_private.can_access_school(uuid), cyient_private.can_manage_roster(uuid) from public, anon, authenticated;
grant execute on function cyient_private.current_staff_id(), cyient_private.current_staff_role(), cyient_private.current_staff_school(), cyient_private.can_access_school(uuid), cyient_private.can_manage_roster(uuid) to authenticated;

drop policy if exists staff_profiles_select_all on public.staff_profiles;
create policy staff_profiles_select_all on public.staff_profiles for select to authenticated
using ((select cyient_private.current_staff_role()) = 'admin' or (user_id = (select auth.uid()) and is_active and deleted_at is null));
drop policy if exists staff_profiles_insert_admin on public.staff_profiles;
create policy staff_profiles_insert_admin on public.staff_profiles for insert to authenticated with check ((select cyient_private.current_staff_role()) = 'admin');
drop policy if exists staff_profiles_update_admin on public.staff_profiles;
create policy staff_profiles_update_admin on public.staff_profiles for update to authenticated
using ((select cyient_private.current_staff_role()) = 'admin') with check ((select cyient_private.current_staff_role()) = 'admin');

drop policy if exists schools_select_all on public.schools;
create policy schools_select_all on public.schools for select to authenticated using (cyient_private.can_access_school(id));
drop policy if exists schools_insert_admin on public.schools;
create policy schools_insert_admin on public.schools for insert to authenticated with check ((select cyient_private.current_staff_role()) = 'admin');
drop policy if exists schools_update_admin on public.schools;
create policy schools_update_admin on public.schools for update to authenticated using ((select cyient_private.current_staff_role()) = 'admin') with check ((select cyient_private.current_staff_role()) = 'admin');

drop policy if exists classes_select_all on public.classes;
create policy classes_select_all on public.classes for select to authenticated using (cyient_private.can_manage_roster(school_id));
drop policy if exists classes_insert_admin_trainer on public.classes;
create policy classes_insert_admin_trainer on public.classes for insert to authenticated with check (cyient_private.can_manage_roster(school_id));
drop policy if exists classes_update_admin_trainer on public.classes;
create policy classes_update_admin_trainer on public.classes for update to authenticated using (cyient_private.can_manage_roster(school_id)) with check (cyient_private.can_manage_roster(school_id));

drop policy if exists students_select_all on public.students;
create policy students_select_all on public.students for select to authenticated using (cyient_private.can_manage_roster(school_id));
drop policy if exists students_insert_admin_trainer on public.students;
create policy students_insert_admin_trainer on public.students for insert to authenticated with check (
  cyient_private.can_manage_roster(school_id) and exists (select 1 from public.classes c where c.id = class_id and c.school_id = students.school_id and c.deleted_at is null));
drop policy if exists students_update_admin_trainer on public.students;
create policy students_update_admin_trainer on public.students for update to authenticated using (cyient_private.can_manage_roster(school_id)) with check (
  cyient_private.can_manage_roster(school_id) and exists (select 1 from public.classes c where c.id = class_id and c.school_id = students.school_id));

drop policy if exists trainer_attendance_select_all on public.trainer_attendance;
create policy trainer_attendance_select_all on public.trainer_attendance for select to authenticated
using ((select cyient_private.current_staff_role()) = 'admin' or trainer_id = (select cyient_private.current_staff_id()));
drop policy if exists trainer_attendance_insert_own on public.trainer_attendance;
create policy trainer_attendance_insert_own on public.trainer_attendance for insert to authenticated
with check (trainer_id = (select cyient_private.current_staff_id()) and cyient_private.can_manage_roster(school_id));
drop policy if exists trainer_attendance_update_admin on public.trainer_attendance;
create policy trainer_attendance_update_admin on public.trainer_attendance for update to authenticated
using ((select cyient_private.current_staff_role()) = 'admin' or (trainer_id = (select cyient_private.current_staff_id()) and (select cyient_private.current_staff_role()) = 'trainer'))
with check ((select cyient_private.current_staff_role()) = 'admin' or (trainer_id = (select cyient_private.current_staff_id()) and (select cyient_private.current_staff_role()) = 'trainer' and (select cyient_private.current_staff_school()) = school_id));

drop policy if exists student_attendance_select_all on public.student_attendance;
create policy student_attendance_select_all on public.student_attendance for select to authenticated using (cyient_private.can_manage_roster(school_id));
drop policy if exists student_attendance_insert_trainer_admin on public.student_attendance;
create policy student_attendance_insert_trainer_admin on public.student_attendance for insert to authenticated with check (
  marked_by = (select cyient_private.current_staff_id()) and cyient_private.can_manage_roster(school_id)
  and exists (select 1 from public.students s where s.id = student_id and s.school_id = student_attendance.school_id and s.class_id = student_attendance.class_id and s.deleted_at is null));
drop policy if exists student_attendance_update_trainer_admin on public.student_attendance;
create policy student_attendance_update_trainer_admin on public.student_attendance for update to authenticated
using (cyient_private.can_manage_roster(school_id)) with check (
  marked_by = (select cyient_private.current_staff_id()) and cyient_private.can_manage_roster(school_id)
  and exists (select 1 from public.students s where s.id = student_id and s.school_id = student_attendance.school_id and s.class_id = student_attendance.class_id));

drop policy if exists leave_requests_select_all on public.leave_requests;
create policy leave_requests_select_all on public.leave_requests for select to authenticated
using ((select cyient_private.current_staff_role()) = 'admin' or trainer_id = (select cyient_private.current_staff_id()));
drop policy if exists leave_requests_insert_own on public.leave_requests;
create policy leave_requests_insert_own on public.leave_requests for insert to authenticated
with check (trainer_id = (select cyient_private.current_staff_id()) and (select cyient_private.current_staff_role()) = 'trainer' and (select cyient_private.current_staff_school()) = school_id and status = 'pending' and start_date <= end_date);
drop policy if exists leave_requests_update_admin on public.leave_requests;
create policy leave_requests_update_admin on public.leave_requests for update to authenticated
using ((select cyient_private.current_staff_role()) = 'admin' and status = 'pending') with check ((select cyient_private.current_staff_role()) = 'admin' and approved_by = (select cyient_private.current_staff_id()) and status in ('approved','rejected'));

drop policy if exists issue_reports_select_all on public.issue_reports;
create policy issue_reports_select_all on public.issue_reports for select to authenticated using (cyient_private.can_access_school(school_id));
drop policy if exists issue_reports_insert_own on public.issue_reports;
create policy issue_reports_insert_own on public.issue_reports for insert to authenticated
with check (trainer_id = (select cyient_private.current_staff_id()) and cyient_private.can_manage_roster(school_id) and status = 'reported');
-- Only the controlled transition function may change status/approval history.
drop policy if exists issue_reports_update_involved on public.issue_reports;
drop policy if exists issue_approval_history_insert_involved on public.issue_approval_history;
drop policy if exists issue_approval_history_select_all on public.issue_approval_history;
create policy issue_approval_history_select_all on public.issue_approval_history for select to authenticated
using (exists(select 1 from public.issue_reports i where i.id = issue_report_id and cyient_private.can_access_school(i.school_id)));

drop policy if exists service_provider_assignments_select_all on public.service_provider_assignments;
create policy service_provider_assignments_select_all on public.service_provider_assignments for select to authenticated
using ((select cyient_private.current_staff_role()) = 'admin' or service_provider_id = (select cyient_private.current_staff_id()));

-- Guard attendance integrity for direct authenticated API requests as well as the app.
create or replace function cyient_private.guard_trainer_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare location public.schools%rowtype; earth_distance double precision; day text; actor_role text;
begin
  if auth.uid() is null then return new; end if;
  actor_role := cyient_private.current_staff_role();
  if tg_op = 'UPDATE' then
    if actor_role = 'trainer' then
      if old.check_out_time is not null or new.check_out_time is null then raise exception 'Attendance already closed or checkout missing'; end if;
      -- A trainer may only check out; all original check-in fields stay unchanged.
      if (to_jsonb(new) - 'check_out_time' - 'updated_at') is distinct from (to_jsonb(old) - 'check_out_time' - 'updated_at') then raise exception 'Only checkout can be changed'; end if;
      new.check_out_time := now();
    end if;
    return new;
  end if;
  if new.trainer_id is distinct from cyient_private.current_staff_id() or actor_role not in ('admin','trainer') then raise exception 'Attendance actor mismatch'; end if;
  select * into location from public.schools where id = new.school_id and is_active and deleted_at is null;
  if not found then raise exception 'Active school required'; end if;
  if actor_role = 'trainer' then
    if cyient_private.current_staff_school() is distinct from new.school_id or new.gps_permission_denied or new.is_mock_location or new.mock_location_suspected
      or new.check_in_latitude is null or new.check_in_longitude is null
      or not (new.check_in_latitude between -90 and 90 and new.check_in_longitude between -180 and 180)
      or new.gps_accuracy_meters is null or not (new.gps_accuracy_meters between 0 and 100)
    then raise exception 'A valid location near the assigned school is required'; end if;
    earth_distance := 6371000 * 2 * asin(least(1::double precision, sqrt(greatest(0::double precision,
      power(sin(radians(new.check_in_latitude-location.latitude)/2),2)
      + cos(radians(location.latitude))*cos(radians(new.check_in_latitude))*power(sin(radians(new.check_in_longitude-location.longitude)/2),2)))));
    if earth_distance > location.geofence_radius_meters then raise exception 'Outside school geofence'; end if;
    new.check_in_distance_meters := earth_distance; new.geofence_violation := false;
  end if;
  day := to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD');
  if exists(select 1 from public.trainer_attendance a where a.trainer_id = new.trainer_id and a.school_id = new.school_id
             and (a.check_in_time at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date) then
    raise exception 'Already checked in today';
  end if;
  new.check_in_time := now(); new.check_out_time := null; new.status := 'present';
  new.idempotency_key := 'checkin_' || new.trainer_id::text || '_' || new.school_id::text || '_' || day;
  return new;
end $$;
revoke all on function cyient_private.guard_trainer_attendance() from public, anon, authenticated;
drop trigger if exists trg_guard_trainer_attendance on public.trainer_attendance;
create trigger trg_guard_trainer_attendance before insert or update on public.trainer_attendance for each row execute function cyient_private.guard_trainer_attendance();

-- Preserve existing audit trigger references by moving the baseline function before replacing it.
do $$ begin
  if to_regprocedure('public.audit_trigger_func()') is not null and to_regprocedure('cyient_private.audit_trigger_func()') is null then
    alter function public.audit_trigger_func() set schema cyient_private;
  end if;
end $$;
alter function public.set_updated_at() set search_path = '';
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Audit runs as the table owner, not the caller (there is intentionally no client insert policy).
create or replace function cyient_private.audit_trigger_func() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log(table_name, record_id, action, actor_id, actor_role, old_values, new_values)
  values(tg_table_name, case when tg_op = 'DELETE' then old.id else new.id end, lower(tg_op),
    cyient_private.current_staff_id(), cyient_private.current_staff_role(),
    case when tg_op <> 'INSERT' then to_jsonb(old) else null end,
    case when tg_op <> 'DELETE' then to_jsonb(new) else null end);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function cyient_private.audit_trigger_func() from public, anon, authenticated;

-- Link an existing Auth account without exposing auth.users or requiring a service-role key.
create or replace function cyient_private.link_staff_login(profile_id uuid, login_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare matched_user uuid;
begin
  if cyient_private.current_staff_role() is distinct from 'admin' then raise exception 'Admin access required'; end if;
  select id into matched_user from auth.users where lower(email) = lower(trim(login_email)) limit 1;
  if matched_user is null then raise exception 'Create this email in Supabase Authentication first'; end if;
  update public.staff_profiles set user_id = matched_user, email = lower(trim(login_email))
    where id = profile_id and deleted_at is null and role in ('trainer','service_provider')
      and (user_id is null or user_id = matched_user);
  if not found then raise exception 'Staff profile is missing or already linked to a different account'; end if;
end $$;
revoke all on function cyient_private.link_staff_login(uuid,text) from public, anon, authenticated;
grant execute on function cyient_private.link_staff_login(uuid,text) to authenticated;

-- The API entry point is an invoker wrapper. The private function enforces the caller role.
create or replace function public.link_staff_login(profile_id uuid, login_email text) returns void
language sql security invoker set search_path = '' as $$
  select cyient_private.link_staff_login(profile_id, login_email)
$$;
revoke all on function public.link_staff_login(uuid,text) from public, anon, authenticated;
grant execute on function public.link_staff_login(uuid,text) to authenticated;

-- State changes and audit history commit in the same transaction. Existing status values are retained.
create or replace function cyient_private.transition_issue(issue_id uuid, next_status text, rejection text default null, resolution_photos text[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare item public.issue_reports%rowtype; actor uuid; actor_role text; allowed_role text; expected text; history_action text;
begin
  actor := cyient_private.current_staff_id(); actor_role := cyient_private.current_staff_role();
  select * into item from public.issue_reports where id = issue_id and deleted_at is null for update;
  if not found or actor is null or not cyient_private.can_access_school(item.school_id) then raise exception 'Issue not available'; end if;
  case item.status
    when 'reported' then expected := 'inspected'; allowed_role := 'service_provider';
    when 'inspected' then expected := 'resolved'; allowed_role := 'service_provider';
    when 'resolved' then expected := 'pending_teacher_approval'; allowed_role := 'service_provider';
    when 'pending_teacher_approval' then expected := 'pending_admin_approval'; allowed_role := 'trainer';
    when 'pending_admin_approval' then expected := 'approved'; allowed_role := 'admin';
    else raise exception 'Issue is closed';
  end case;
  if actor_role is distinct from allowed_role and actor_role is distinct from 'admin' then raise exception 'Not authorized for this approval stage'; end if;
  if next_status is distinct from expected and next_status is distinct from 'rejected' then raise exception 'Invalid status transition'; end if;
  if next_status = 'rejected' and coalesce(trim(rejection),'') = '' then raise exception 'Rejection reason required'; end if;
  history_action := case when next_status in ('inspected','resolved','rejected') then next_status when next_status = 'pending_teacher_approval' then 'submitted' else 'approved' end;
  update public.issue_reports set status = next_status, rejection_reason = case when next_status = 'rejected' then trim(rejection) else null end,
    current_approval_stage = case next_status when 'inspected' then 'service_provider' when 'resolved' then 'service_provider' when 'pending_teacher_approval' then 'teacher' when 'pending_admin_approval' then 'admin' else null end,
    service_provider_id = case when actor_role = 'service_provider' then actor else item.service_provider_id end,
    after_photo_urls = case when next_status = 'resolved' and resolution_photos is not null then resolution_photos else item.after_photo_urls end
    where id = issue_id;
  insert into public.issue_approval_history(issue_report_id,actor_id,actor_role,action,rejection_reason)
    values(issue_id,actor,actor_role,history_action,case when next_status = 'rejected' then trim(rejection) else null end);
end $$;
revoke all on function cyient_private.transition_issue(uuid,text,text,text[]) from public, anon, authenticated;
grant execute on function cyient_private.transition_issue(uuid,text,text,text[]) to authenticated;

create or replace function public.transition_issue(issue_id uuid, next_status text, rejection text default null, resolution_photos text[] default null) returns void
language sql security invoker set search_path = '' as $$
  select cyient_private.transition_issue(issue_id, next_status, rejection, resolution_photos)
$$;
revoke all on function public.transition_issue(uuid,text,text,text[]) from public, anon, authenticated;
grant execute on function public.transition_issue(uuid,text,text,text[]) to authenticated;

-- Private photo bucket. Paths are school_uuid/user_uuid/random-file; no public URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('issue-photos','issue-photos',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists issue_photo_read on storage.objects;
create policy issue_photo_read on storage.objects for select to authenticated using (
  bucket_id = 'issue-photos' and exists(select 1 from public.schools s where s.id::text = (storage.foldername(name))[1] and cyient_private.can_access_school(s.id)));
drop policy if exists issue_photo_upload on storage.objects;
create policy issue_photo_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'issue-photos' and (storage.foldername(name))[2] = (select auth.uid())::text
  and exists(select 1 from public.schools s where s.id::text = (storage.foldername(name))[1] and cyient_private.can_access_school(s.id)));
commit;
