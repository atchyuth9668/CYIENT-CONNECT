-- Reversible, independent school and staff removal. Historical records stay intact.
begin;
-- Archived or inactive schools must not remain accessible through stale staff assignments.
create or replace function cyient_private.can_access_school(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cyient_private.current_staff_role() = 'admin' or (
    exists(select 1 from public.schools s where s.id = target and s.is_active and s.deleted_at is null)
    and (cyient_private.current_staff_school() = target
      or (cyient_private.current_staff_role() = 'service_provider' and exists (
        select 1 from public.service_provider_assignments a where a.school_id = target and a.service_provider_id = cyient_private.current_staff_id()
      )))
  ), false)
$$;
create or replace function cyient_private.can_manage_roster(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cyient_private.current_staff_role() = 'admin' or (
    cyient_private.current_staff_role() = 'trainer' and cyient_private.current_staff_school() = target
    and exists(select 1 from public.schools s where s.id = target and s.is_active and s.deleted_at is null)
  ), false)
$$;
-- A school deletion does not delete its staff. Preserve accounts and unassign current staff
-- in the same transaction, while historic attendance, leaves and issues retain their IDs.
create or replace function public.archive_school(target_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if (select cyient_private.current_staff_role()) is distinct from 'admin' then
    raise exception 'Administrator access required';
  end if;
  update public.schools set deleted_at=now(),is_active=false where id=target_id and deleted_at is null;
  if not found then raise exception 'School not found or already deleted'; end if;
  update public.staff_profiles set school_id=null where school_id=target_id and deleted_at is null and role in ('trainer','service_provider');
end
$$;
-- Staff deletion removes app access but leaves every historical foreign key intact.
create or replace function public.archive_staff(target_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if (select cyient_private.current_staff_role()) is distinct from 'admin' then
    raise exception 'Administrator access required';
  end if;
  update public.staff_profiles set deleted_at=now(),is_active=false
    where id=target_id and deleted_at is null and role in ('trainer','service_provider');
  if not found then raise exception 'Staff not found, already deleted, or protected'; end if;
end
$$;
revoke all on function public.archive_school(uuid), public.archive_staff(uuid) from public, anon, authenticated;
grant execute on function public.archive_school(uuid), public.archive_staff(uuid) to authenticated;
commit;
