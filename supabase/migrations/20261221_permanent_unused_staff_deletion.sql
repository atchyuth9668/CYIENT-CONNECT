-- Only an administrator may permanently delete an unused archived staff profile.
-- Protect trainer identities required by historical schools and activity, and
-- remove the linked Auth identity atomically so an unused email can be reused.
-- The public wrapper is invoker-only; no direct DELETE table grant is exposed.
create or replace function cyient_private.purge_archived_staff(target_id uuid, confirmation_text text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target public.staff_profiles%rowtype;
begin
  if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' then
    raise exception 'Administrator access required.';
  end if;

  select * into target from public.staff_profiles where id=target_id for update;
  if not found or target.deleted_at is null or target.is_active or target.role not in ('trainer','service_provider')
     or target.user_id=auth.uid() then
    raise exception 'Only an archived trainer or service provider can be permanently deleted.';
  end if;
  if confirmation_text is distinct from coalesce(nullif(target.email,''),target.full_name) then
    raise exception 'Type the exact staff email or name to confirm permanent deletion.';
  end if;

  -- A staff identity participating in any assignment or operational activity is
  -- needed for school history, even if the staff member is no longer active.
  if exists(select 1 from public.trainer_assignments where trainer_id=target_id)
    or exists(select 1 from public.trainer_attendance where trainer_id=target_id)
    or exists(select 1 from public.student_attendance where marked_by=target_id)
    or exists(select 1 from public.leave_requests where trainer_id=target_id or approved_by=target_id)
    or exists(select 1 from public.issue_reports where trainer_id=target_id or service_provider_id=target_id)
    or exists(select 1 from public.issue_approval_history where actor_id=target_id)
    or exists(select 1 from public.service_provider_assignments where service_provider_id=target_id)
  then
    raise exception 'This staff member has assignment or operational history. Keep the profile archived to preserve school records.';
  end if;

  if target.user_id is not null then
    -- Lock the Auth identity as well; only the account directly linked to this
    -- staff profile can be removed. Never resolve an account from typed email.
    perform id from auth.users where id=target.user_id for update;
    if not found then raise exception 'Linked login not found. Refresh the staff directory.'; end if;
    if exists(select 1 from public.staff_profiles where user_id=target.user_id and id<>target_id) then
      raise exception 'This login is linked to another staff profile.';
    end if;
    -- Never delete owned objects or leave storage references inaccessible.
    if exists(select 1 from storage.objects where owner_id=target.user_id::text or owner=target.user_id
      or (bucket_id='issue-photos' and split_part(name,'/',2)=target.user_id::text)) then
      raise exception 'This staff member owns stored files or issue photos. Keep the profile archived to preserve those records.';
    end if;
  end if;

  -- Foreign keys protect the transaction; a failure rolls back both deletes.
  -- Existing audit entries are retained, and all old JWTs lose app access
  -- because the app's authorization requires a current, active staff row.
  delete from public.staff_profiles where id=target_id;
  if target.user_id is not null then
    delete from auth.users where id=target.user_id;
  end if;
end;
$$;
revoke all on function cyient_private.purge_archived_staff(uuid,text) from public,anon,authenticated;
grant execute on function cyient_private.purge_archived_staff(uuid,text) to authenticated;

create or replace function public.purge_archived_staff(target_id uuid, confirmation_text text)
returns void
language sql security invoker set search_path = ''
as $$
  select cyient_private.purge_archived_staff(target_id,confirmation_text)
$$;
revoke all on function public.purge_archived_staff(uuid,text) from public,anon,authenticated;
grant execute on function public.purge_archived_staff(uuid,text) to authenticated;
