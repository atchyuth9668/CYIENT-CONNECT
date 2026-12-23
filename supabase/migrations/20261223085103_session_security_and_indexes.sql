begin;
-- Never require MFA of unenrolled staff. A verified factor requires AAL2.
create or replace function cyient_private.staff_session_ready() returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((
    select case
      when u.raw_app_meta_data->>'cyient_must_change_password'='true' then false
      when exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status::text='verified')
        and (select auth.jwt()->>'aal') is distinct from 'aal2' then false
      when u.raw_app_meta_data ? 'cyient_password_changed_at' then exists(
        select 1 from auth.sessions s where s.id::text=(select auth.jwt()->>'session_id')
          and s.user_id=u.id
          and s.created_at>(u.raw_app_meta_data->>'cyient_password_changed_at')::timestamptz
      )
      else true end
    from auth.users u where u.id=(select auth.uid())
  ),false)
$$;
-- After an admin-reset, require a session made with the newly issued password.
create or replace function cyient_private.staff_initial_session_ready() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((
   select u.raw_app_meta_data->>'cyient_must_change_password'='true'
    and (not (u.raw_app_meta_data ? 'cyient_password_changed_at') or exists(
     select 1 from auth.sessions s where s.id::text=(select auth.jwt()->>'session_id')
       and s.user_id=u.id and s.created_at>(u.raw_app_meta_data->>'cyient_password_changed_at')::timestamptz))
    and (not exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status::text='verified')
      or (select auth.jwt()->>'aal')='aal2')
   from auth.users u where u.id=(select auth.uid())
 ),false)
$$;
revoke all on function cyient_private.staff_initial_session_ready() from public,anon,authenticated;
grant execute on function cyient_private.staff_initial_session_ready() to authenticated;
create or replace function public.staff_initial_session_ready() returns boolean
language sql stable security invoker set search_path='' as $$ select cyient_private.staff_initial_session_ready() $$;
revoke all on function public.staff_initial_session_ready() from public,anon,authenticated;
grant execute on function public.staff_initial_session_ready() to authenticated;

create index if not exists audit_log_actor_idx on public.audit_log(actor_id);
create index if not exists leave_requests_approved_by_idx on public.leave_requests(approved_by);
create index if not exists service_provider_assignments_school_idx on public.service_provider_assignments(school_id);
create index if not exists staff_profiles_school_idx on public.staff_profiles(school_id);
create index if not exists student_attendance_marked_by_idx on public.student_attendance(marked_by);
create index if not exists students_class_idx on public.students(class_id);
commit;
