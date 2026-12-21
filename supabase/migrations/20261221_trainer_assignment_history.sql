-- Preserve trainer identity and school assignment periods independently.
begin;
create table if not exists public.trainer_assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete restrict,
  trainer_id uuid not null references public.staff_profiles(id) on delete restrict,
  started_on date not null,
  ended_on date,
  start_source text not null default 'recorded' check (start_source in ('recorded','confirmed','legacy_profile','legacy_activity')),
  end_reason text check (end_reason in ('replaced','left_organization','transferred','unassigned','inactive','staff_deleted','school_deleted','role_changed','legacy_history')),
  notes text,
  created_at timestamptz not null default now(),
  check (ended_on is null or ended_on >= started_on),
  check ((ended_on is null) = (end_reason is null))
);
create unique index if not exists trainer_assignments_one_current on public.trainer_assignments(trainer_id) where ended_on is null;
create index if not exists trainer_assignments_school_period on public.trainer_assignments(school_id,started_on desc);
create index if not exists trainer_assignments_trainer_period on public.trainer_assignments(trainer_id,started_on desc);
alter table public.trainer_assignments enable row level security;
revoke all on public.trainer_assignments from public,anon,authenticated;
grant select on public.trainer_assignments to authenticated;
drop policy if exists trainer_assignments_admin_read on public.trainer_assignments;
create policy trainer_assignments_admin_read on public.trainer_assignments for select to authenticated
using ((select cyient_private.current_staff_role())='admin');

-- Keep the staff record if its Auth login is removed (never cascade delete attendance).
alter table public.staff_profiles drop constraint if exists staff_profiles_user_id_fkey;
alter table public.staff_profiles add constraint staff_profiles_user_id_fkey
foreign key(user_id) references auth.users(id) on delete set null;

-- Recover known historical school/trainer pairs from activity. These dates describe
-- observed activity, not verified employment dates. Do not fabricate missing tenures.
with activity as (
  select trainer_id,school_id,(coalesce(check_in_time,created_at) at time zone 'Asia/Kolkata')::date d from public.trainer_attendance
  union all select marked_by,school_id,attendance_date from public.student_attendance
  union all select trainer_id,school_id,(created_at at time zone 'Asia/Kolkata')::date from public.leave_requests
  union all select trainer_id,school_id,(created_at at time zone 'Asia/Kolkata')::date from public.issue_reports
), spans as (
  select a.trainer_id,a.school_id,min(a.d) first_day,max(a.d) last_day
  from activity a join public.staff_profiles p on p.id=a.trainer_id and p.role='trainer'
  where a.school_id is not null and a.d is not null group by a.trainer_id,a.school_id
)
insert into public.trainer_assignments(school_id,trainer_id,started_on,ended_on,start_source,end_reason,notes)
select x.school_id,x.trainer_id,x.first_day,x.last_day,'legacy_activity','legacy_history','Dates represent recorded activity only; original joining/leaving dates are unknown.'
from spans x join public.staff_profiles p on p.id=x.trainer_id
where not (p.school_id is not distinct from x.school_id and p.is_active and p.deleted_at is null)
  and not exists(select 1 from public.trainer_assignments a where a.school_id=x.school_id and a.trainer_id=x.trainer_id);

-- The stored profile date is only an estimate of the existing assignment start.
insert into public.trainer_assignments(school_id,trainer_id,started_on,ended_on,start_source,end_reason,notes)
select p.school_id,p.id,(p.created_at at time zone 'Asia/Kolkata')::date,
  case when p.is_active and p.deleted_at is null and s.deleted_at is null then null else greatest((p.created_at at time zone 'Asia/Kolkata')::date,(coalesce(p.deleted_at,p.updated_at) at time zone 'Asia/Kolkata')::date) end,
  'legacy_profile',
  case when p.is_active and p.deleted_at is null and s.deleted_at is null then null else 'legacy_history' end,
  'Existing profile backfill; the actual joining/leaving date was not previously collected.'
from public.staff_profiles p join public.schools s on s.id=p.school_id
where p.role='trainer' and not exists(select 1 from public.trainer_assignments a where a.trainer_id=p.id and a.school_id=p.school_id);

-- Automatic history tracking for all existing app workflows: initial creation, adding
-- staff, transferring the same trainer, deactivation, deletion and reassignment.
-- The private trigger is the only routine that records ordinary changes; clients have read-only history.
create or replace function cyient_private.track_trainer_assignment() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  current_assignment public.trainer_assignments%rowtype;
  next_school uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  why text;
begin
  if new.role='trainer' and new.is_active and new.deleted_at is null and new.school_id is not null then
    if not exists(select 1 from public.schools s where s.id=new.school_id and s.deleted_at is null) then
      raise exception 'Cannot assign a trainer to a deleted school';
    end if;
    next_school:=new.school_id;
  end if;
  select * into current_assignment from public.trainer_assignments
    where trainer_id=new.id and ended_on is null for update;
  if found then
    if current_assignment.school_id is not distinct from next_school then return new; end if;
    why:=case when new.deleted_at is not null then 'staff_deleted'
      when new.role<>'trainer' then 'role_changed'
      when next_school is not null then 'transferred'
      when not new.is_active then 'inactive'
      when exists(select 1 from public.schools s where s.id=current_assignment.school_id and s.deleted_at is not null) then 'school_deleted'
      else 'unassigned' end;
    update public.trainer_assignments set ended_on=greatest(today,started_on),end_reason=why where id=current_assignment.id;
  end if;
  if next_school is not null then
    insert into public.trainer_assignments(school_id,trainer_id,started_on,start_source)
    values(next_school,new.id,today,'recorded');
  end if;
  return new;
end $$;
revoke all on function cyient_private.track_trainer_assignment() from public,anon,authenticated;
drop trigger if exists trg_track_trainer_assignment on public.staff_profiles;
create trigger trg_track_trainer_assignment after insert or update of school_id,role,is_active,deleted_at
on public.staff_profiles for each row execute function cyient_private.track_trainer_assignment();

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
    insert into public.staff_profiles(school_id,role,full_name,phone,email,is_active)
    values(target_school,'trainer',trim(new_trainer->>'full_name'),given_phone,nullif(given_email,''),true) returning id into incoming_id;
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
