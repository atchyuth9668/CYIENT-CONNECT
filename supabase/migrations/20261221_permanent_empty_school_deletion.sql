-- Deliberate removal of unused archived schools. Never cascade away actual
-- classroom, attendance, leave, issue, or service-provider history.
-- Keep the permanent-delete privilege behind an authenticated RPC, not a table
-- grant. Only closed trainer assignment links for an explicitly confirmed empty
-- archived school are removed; staff profiles, Auth accounts, and audit remain.
create or replace function cyient_private.purge_archived_school(target_id uuid, confirmation_code text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target public.schools%rowtype;
begin
  if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' then
    raise exception 'Administrator access required.';
  end if;

  select * into target from public.schools where id=target_id for update;
  if not found or target.deleted_at is null or target.is_active then
    raise exception 'Only an archived school can be permanently deleted.';
  end if;
  if confirmation_code is distinct from target.code then
    raise exception 'Type the exact school code to confirm permanent deletion.';
  end if;

  -- Locking the parent row prevents concurrent foreign-key child inserts from
  -- racing these checks. Refuse to remove any school with operational history.
  if exists(select 1 from public.classes where school_id=target_id)
    or exists(select 1 from public.students where school_id=target_id)
    or exists(select 1 from public.trainer_attendance where school_id=target_id)
    or exists(select 1 from public.student_attendance where school_id=target_id)
    or exists(select 1 from public.leave_requests where school_id=target_id)
    or exists(select 1 from public.issue_reports where school_id=target_id)
    or exists(select 1 from public.service_provider_assignments where school_id=target_id)
    or exists(select 1 from public.staff_profiles where school_id=target_id and deleted_at is null)
    or exists(select 1 from public.trainer_assignments where school_id=target_id and ended_on is null)
  then
    raise exception 'This school contains linked staff or saved operational records. Keep it archived to preserve its history.';
  end if;
  if exists(select 1 from storage.objects where bucket_id='issue-photos' and split_part(name,'/',1)=target_id::text) then
    raise exception 'This school contains stored issue photos. Keep it archived to preserve its history.';
  end if;

  -- The school's ended assignments can be removed only as part of this explicit,
  -- confirmed purge. The trainer profile and all other school assignments survive.
  delete from public.trainer_assignments where school_id=target_id;
  delete from public.schools where id=target_id;
end;
$$;
revoke all on function cyient_private.purge_archived_school(uuid,text) from public,anon,authenticated;
grant execute on function cyient_private.purge_archived_school(uuid,text) to authenticated;

create or replace function public.purge_archived_school(target_id uuid, confirmation_code text)
returns void
language sql security invoker set search_path = ''
as $$
  select cyient_private.purge_archived_school(target_id,confirmation_code)
$$;
revoke all on function public.purge_archived_school(uuid,text) from public,anon,authenticated;
grant execute on function public.purge_archived_school(uuid,text) to authenticated;
