-- Gate all workspace access for newly provisioned logins until the initial
-- password has been changed. Always consult protected Auth app_metadata live,
-- rather than trusting a stale token or the editable user_metadata.
begin;
create or replace function cyient_private.staff_session_ready() returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce((
    select case
      when u.raw_app_meta_data->>'cyient_must_change_password'='true' then false
      when u.raw_app_meta_data ? 'cyient_password_changed_at' then exists(
        select 1 from auth.sessions s
        where s.id::text = (select auth.jwt()->>'session_id')
          and s.user_id=u.id
          and s.created_at > (u.raw_app_meta_data->>'cyient_password_changed_at')::timestamptz
      )
      else true end
    from auth.users u where u.id=(select auth.uid())
  ),false)
$$;
revoke all on function cyient_private.staff_session_ready() from public,anon,authenticated;
grant execute on function cyient_private.staff_session_ready() to authenticated;
create or replace function cyient_private.current_staff_id() returns uuid
language sql stable security definer set search_path='' as $$
  select id from public.staff_profiles where user_id=(select auth.uid()) and is_active and deleted_at is null
    and (select cyient_private.staff_session_ready()) limit 1
$$;
create or replace function cyient_private.current_staff_role() returns text
language sql stable security definer set search_path='' as $$
  select role from public.staff_profiles where user_id=(select auth.uid()) and is_active and deleted_at is null
    and (select cyient_private.staff_session_ready()) limit 1
$$;
create or replace function cyient_private.current_staff_school() returns uuid
language sql stable security definer set search_path='' as $$
  select school_id from public.staff_profiles where user_id=(select auth.uid()) and is_active and deleted_at is null
    and (select cyient_private.staff_session_ready()) limit 1
$$;
-- A signed-in user can check their gate without granting access to data.
create or replace function public.staff_session_ready() returns boolean
language sql stable security invoker set search_path='' as $$
 select cyient_private.staff_session_ready()
$$;
revoke all on function public.staff_session_ready() from public,anon,authenticated;
grant execute on function public.staff_session_ready() to authenticated;

-- The default password is stored in Vault, not in this repo or any browser code.
-- The service-only Edge Function reads it via this narrow RPC.
create or replace function public.trainer_initial_password() returns text
language sql stable security invoker set search_path='' as $$
 select decrypted_secret from vault.decrypted_secrets where name='cyient_trainer_initial_password' limit 1
$$;
revoke all on function public.trainer_initial_password() from public,anon,authenticated;
grant execute on function public.trainer_initial_password() to service_role;

create or replace function public.create_school_with_trainer(school_data jsonb, trainer_data jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  new_school_id uuid;
  given_email text := lower(trim(coalesce(trainer_data->>'email','')));
  login_id uuid := nullif(trainer_data->>'user_id','')::uuid;
  lat double precision := (school_data->>'latitude')::double precision;
  lng double precision := (school_data->>'longitude')::double precision;
  radius integer := (school_data->>'geofence_radius_meters')::integer;
begin
  if (select cyient_private.current_staff_role()) is distinct from 'admin' then
    raise exception 'Administrator access required';
  end if;
  if coalesce(trim(school_data->>'name'),'') = '' or coalesce(trim(school_data->>'code'),'') = ''
     or coalesce(trim(school_data->>'maps_url'),'') = ''
     or lat is null or lng is null or not (lat between -90 and 90 and lng between -180 and 180)
     or radius is null or radius < 10 then
    raise exception 'Valid school name, code, map location and geofence required';
  end if;
  if coalesce(trim(trainer_data->>'full_name'),'') = '' or coalesce(trim(trainer_data->>'phone'),'') = '' then
    raise exception 'Trainer name and mobile number required';
  end if;
  if given_email<>'' and exists(select 1 from public.staff_profiles p where lower(p.email)=given_email) then
    raise exception 'A staff profile already uses this email. Use the existing trainer or another email.';
  end if;
  insert into public.schools(name,code,city,address,maps_url,latitude,longitude,geofence_radius_meters,is_active)
  values(trim(school_data->>'name'),trim(school_data->>'code'),nullif(trim(school_data->>'city'),''),nullif(trim(school_data->>'address'),''),
    trim(school_data->>'maps_url'),lat,lng,radius,coalesce((school_data->>'is_active')::boolean,true))
  returning id into new_school_id;
  insert into public.staff_profiles(school_id,role,full_name,phone,email,is_active,user_id)
  values(new_school_id,'trainer',trim(trainer_data->>'full_name'),trim(trainer_data->>'phone'),nullif(given_email,''),true,login_id);
  return new_school_id;
end $$;
revoke all on function public.create_school_with_trainer(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.create_school_with_trainer(jsonb,jsonb) to authenticated;

-- Atomic replacement: keep both identities, close outgoing assignment, assign incoming
-- existing or new trainer, and record confirmed dates and the reason.
create or replace function cyient_private.replace_school_trainer(
  target_school uuid, outgoing_trainer uuid, incoming_trainer uuid,
  new_trainer jsonb, last_day date, joining_day date, replacement_reason text, outgoing_left_organization boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare
  old_assignment public.trainer_assignments%rowtype;
  incoming_assignment public.trainer_assignments%rowtype;
  incoming_profile public.staff_profiles%rowtype;
  incoming_id uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  login_id uuid := nullif(new_trainer->>'user_id','')::uuid;
  given_email text := lower(trim(coalesce(new_trainer->>'email','')));
  given_phone text := trim(coalesce(new_trainer->>'phone',''));
begin
  if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' then raise exception 'Administrator access required'; end if;
  if last_day is null or joining_day is null or last_day>today or joining_day>today or joining_day<last_day then
    raise exception 'Enter valid effective dates: the new joining date must be on or after the last working date, and not in the future';
  end if;
  if coalesce(trim(replacement_reason),'')='' or length(replacement_reason)>1000 then raise exception 'Enter a replacement reason (up to 1000 characters)'; end if;
  perform 1 from public.schools where id=target_school and is_active and deleted_at is null for update;
  if not found then raise exception 'Active school not found'; end if;
  perform 1 from public.staff_profiles where id=outgoing_trainer and school_id=target_school and role='trainer' and is_active and deleted_at is null for update;
  if not found then raise exception 'Outgoing trainer is no longer assigned to this school'; end if;
  select * into old_assignment from public.trainer_assignments where trainer_id=outgoing_trainer and school_id=target_school and ended_on is null for update;
  if not found then raise exception 'Current assignment missing; refresh and try again'; end if;
  if last_day<old_assignment.started_on then raise exception 'Last working date cannot be before the recorded assignment start'; end if;
  if exists(select 1 from public.trainer_attendance a where a.trainer_id=outgoing_trainer and a.school_id=target_school and (a.check_in_time at time zone 'Asia/Kolkata')::date>last_day) then
    raise exception 'Existing trainer attendance occurs after the selected last working date';
  end if;

  if incoming_trainer is not null then
    if incoming_trainer=outgoing_trainer then raise exception 'Choose a different trainer'; end if;
    select * into incoming_profile from public.staff_profiles where id=incoming_trainer and role='trainer' and deleted_at is null for update;
    if not found or (incoming_profile.school_id=target_school and incoming_profile.is_active) then raise exception 'Incoming trainer is unavailable or already assigned to this school'; end if;
    select * into incoming_assignment from public.trainer_assignments where trainer_id=incoming_trainer and ended_on is null for update;
    if found and joining_day<incoming_assignment.started_on then raise exception 'Joining date precedes the incoming trainer’s current assignment'; end if;
    if exists(select 1 from public.trainer_assignments a where a.trainer_id=incoming_trainer and a.ended_on is not null and a.ended_on>joining_day) then
      raise exception 'Joining date overlaps a prior assignment';
    end if;
    if incoming_assignment.id is not null and exists(select 1 from public.trainer_attendance a where a.trainer_id=incoming_trainer and a.school_id=incoming_assignment.school_id and (a.check_in_time at time zone 'Asia/Kolkata')::date>joining_day) then
      raise exception 'Incoming trainer has later attendance at another school; choose a later joining date';
    end if;
    update public.staff_profiles set school_id=target_school,is_active=true where id=incoming_trainer;
    incoming_id:=incoming_trainer;
    if incoming_assignment.id is not null then
      update public.trainer_assignments set ended_on=joining_day,end_reason='transferred',notes=trim(replacement_reason) where id=incoming_assignment.id;
    end if;
  else
    if coalesce(trim(new_trainer->>'full_name'),'')='' or given_phone !~ '^\+?[0-9 ()-]{7,25}$' or regexp_replace(given_phone,'[^0-9]','','g') !~ '^[0-9]{7,15}$' then
      raise exception 'Enter a new trainer name and valid mobile number';
    end if;
    if given_email<>'' and given_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid trainer email'; end if;
    if given_email<>'' and exists(select 1 from public.staff_profiles p where lower(p.email)=given_email) then
      raise exception 'A staff profile uses this email already. Choose the existing trainer instead (or restore a deleted profile first)';
    end if;
    insert into public.staff_profiles(school_id,role,full_name,phone,email,is_active,user_id)
    values(target_school,'trainer',trim(new_trainer->>'full_name'),given_phone,nullif(given_email,''),true,login_id) returning id into incoming_id;
  end if;

  update public.staff_profiles set school_id=null,is_active=not coalesce(outgoing_left_organization,false)
    where id=outgoing_trainer;
  update public.trainer_assignments set ended_on=last_day,
    end_reason=case when coalesce(outgoing_left_organization,false) then 'left_organization' else 'replaced' end,
    notes=trim(replacement_reason) where id=old_assignment.id;
  update public.trainer_assignments set started_on=joining_day,start_source='confirmed'
    where trainer_id=incoming_id and school_id=target_school and ended_on is null;
  if not found then raise exception 'Incoming assignment was not created'; end if;
  return incoming_id;
end $$;
revoke all on function cyient_private.replace_school_trainer(uuid,uuid,uuid,jsonb,date,date,text,boolean) from public,anon,authenticated;
grant execute on function cyient_private.replace_school_trainer(uuid,uuid,uuid,jsonb,date,date,text,boolean) to authenticated;
create or replace function public.replace_school_trainer(
 target_school uuid,outgoing_trainer uuid,incoming_trainer uuid,new_trainer jsonb,last_day date,joining_day date,replacement_reason text,outgoing_left_organization boolean
) returns uuid language sql security invoker set search_path='' as $$
 select cyient_private.replace_school_trainer(target_school,outgoing_trainer,incoming_trainer,new_trainer,last_day,joining_day,replacement_reason,outgoing_left_organization)
$$;
revoke all on function public.replace_school_trainer(uuid,uuid,uuid,jsonb,date,date,text,boolean) from public,anon,authenticated;
grant execute on function public.replace_school_trainer(uuid,uuid,uuid,jsonb,date,date,text,boolean) to authenticated;

commit;
