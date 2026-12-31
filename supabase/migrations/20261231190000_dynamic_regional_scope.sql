begin;
-- Existing selected-school accounts keep exactly their existing access. A super
-- administrator must opt a regional manager into a named region explicitly.
create table public.regional_manager_scopes (
 staff_id uuid primary key references public.staff_profiles(id) on delete cascade,
 region text not null check(length(region) between 1 and 100 and region=lower(trim(region)))
);
alter table public.regional_manager_scopes enable row level security;
revoke all on public.regional_manager_scopes from public,anon,authenticated;
grant select on public.regional_manager_scopes to authenticated;
create policy regional_scope_read on public.regional_manager_scopes for select to authenticated
 using((select cyient_private.current_staff_role())='admin' or staff_id=(select cyient_private.current_staff_id()));

-- Keep the authorization predicate stable for all existing summary/RLS callers.
create or replace function cyient_private.can_view_school_summary(target uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(cyient_private.current_staff_role()='admin' or (
  cyient_private.current_staff_role() in ('school_coordinator','regional_manager') and
  exists(select 1 from public.schools s where s.id=target and s.is_active and s.deleted_at is null and
   case when cyient_private.current_staff_role()='regional_manager' and exists(select 1 from public.regional_manager_scopes r where r.staff_id=cyient_private.current_staff_id())
    then exists(select 1 from public.regional_manager_scopes r where r.staff_id=cyient_private.current_staff_id() and r.region=lower(trim(s.region)))
    else exists(select 1 from public.oversight_school_assignments a where a.staff_id=cyient_private.current_staff_id() and a.school_id=s.id)
   end)),false)
$$;

create function cyient_private.set_regional_manager_scope(target uuid, region_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare normalized text:=nullif(lower(trim(region_name)),''); old_scope text;
begin
 if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' then raise exception 'Administrator access required' using errcode='42501';end if;
 if not exists(select 1 from public.staff_profiles p where p.id=target and p.role='regional_manager' and p.deleted_at is null for update) then raise exception 'Regional manager not found';end if;
 select region into old_scope from public.regional_manager_scopes where staff_id=target;
 if normalized is null then delete from public.regional_manager_scopes where staff_id=target;
 else
  if length(normalized)>100 or not exists(select 1 from public.schools s where s.is_active and s.deleted_at is null and lower(trim(s.region))=normalized) then raise exception 'Choose a current school region';end if;
  if not exists(select 1 from public.oversight_school_assignments a join public.schools s on s.id=a.school_id where a.staff_id=target and s.is_active and s.deleted_at is null and lower(trim(s.region))=normalized)
    or exists(select 1 from public.oversight_school_assignments a join public.schools s on s.id=a.school_id where a.staff_id=target and lower(trim(s.region)) is distinct from normalized)
    then raise exception 'First assign schools only in the selected region';end if;
  insert into public.regional_manager_scopes(staff_id,region) values(target,normalized) on conflict(staff_id) do update set region=excluded.region;
 end if;
 insert into public.audit_log(table_name,record_id,action,actor_id,actor_role,old_values,new_values)
 values('regional_manager_scopes',target,'update',cyient_private.current_staff_id(),'admin',jsonb_build_object('region',old_scope),jsonb_build_object('region',normalized));
 return target;
end $$;
revoke all on function cyient_private.set_regional_manager_scope(uuid,text) from public,anon,authenticated;
grant execute on function cyient_private.set_regional_manager_scope(uuid,text) to authenticated;
create function public.set_regional_manager_scope(target uuid,region_name text) returns uuid
language sql security invoker set search_path='' as $$select cyient_private.set_regional_manager_scope(target,region_name)$$;
revoke all on function public.set_regional_manager_scope(uuid,text) from public,anon,authenticated;
grant execute on function public.set_regional_manager_scope(uuid,text) to authenticated;

-- Editing explicit assignments revokes opt-in; a new region must be explicitly
-- authorized. Role conversion cannot resurrect an old dynamic grant.
create function cyient_private.clear_dynamic_region() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='staff_profiles' then
  if old.role is distinct from new.role then delete from public.regional_manager_scopes where staff_id=old.id;end if;
  return new;
 end if;
 if tg_op='DELETE' then delete from public.regional_manager_scopes where staff_id=old.staff_id;return old;end if;
 delete from public.regional_manager_scopes where staff_id=new.staff_id;return new;
end $$;
revoke all on function cyient_private.clear_dynamic_region() from public,anon,authenticated;
create trigger clear_region_on_assignment_change after insert or delete on public.oversight_school_assignments for each row execute function cyient_private.clear_dynamic_region();
create trigger clear_region_on_role_change after update of role on public.staff_profiles for each row execute function cyient_private.clear_dynamic_region();
create or replace function cyient_private.generate_scheduled_updates(run_day date default (now() at time zone 'Asia/Kolkata')::date) returns integer language plpgsql security definer set search_path='' as $$
declare wk date:=run_day-(extract(isodow from run_day)::int-1);mo date:=date_trunc('month',run_day)::date;n integer:=0;
begin
 if run_day is null or run_day>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Invalid run date';end if;
 with periods as (select 'weekly'::text freq,wk-7 f,wk-1 t union all select 'monthly', (mo-interval '1 month')::date,mo-1),made as (
 insert into public.school_report_snapshots(school_id,school_name,frequency,from_day,to_day,metrics)
 select s.id,s.name,p.freq,p.f,p.t,cyient_private.school_metrics(s.id,p.f,p.t) from public.schools s cross join periods p where s.is_active and s.deleted_at is null
 on conflict(school_id,frequency,from_day) do nothing returning id,school_id,frequency,from_day)
 insert into public.staff_notifications(recipient_id,kind,title,target_id,dedupe_key)
 select a.id,'report',case when made.frequency='weekly' then 'Weekly school report ready' else 'Monthly school report ready' end,made.id,'report:'||made.id::text from made cross join public.staff_profiles a
 where a.is_active and a.deleted_at is null and (a.role='admin' or (a.role in ('school_coordinator','regional_manager') and
 case when a.role='regional_manager' and exists(select 1 from public.regional_manager_scopes g where g.staff_id=a.id)
 then exists(select 1 from public.regional_manager_scopes g join public.schools s on s.id=made.school_id where g.staff_id=a.id and g.region=lower(trim(s.region)))
 else exists(select 1 from public.oversight_school_assignments x where x.staff_id=a.id and x.school_id=made.school_id) end))
 on conflict do nothing;
 get diagnostics n=row_count;
 insert into public.staff_notifications(recipient_id,kind,title,target_id,dedupe_key)
 select p.id,'issue','Issue repair deadline due or overdue',i.id,'issue-due:'||i.id::text||':'||run_day::text
 from public.issue_reports i join public.schools s on s.id=i.school_id cross join public.staff_profiles p
 where i.deleted_at is null and s.is_active and s.deleted_at is null and i.due_on<=run_day and i.status in ('reported','inspected') and p.is_active and p.deleted_at is null and (p.role='admin' or p.role='service_provider' and (i.assigned_provider_id is null or i.assigned_provider_id=p.id))
 on conflict do nothing;
 insert into public.staff_notifications(recipient_id,kind,title,target_id,dedupe_key)
 select p.id,'inventory','Lab stock below minimum',a.id,'low-stock:'||a.id::text||':'||run_day::text
 from public.lab_assets a join public.schools s on s.id=a.school_id cross join public.staff_profiles p
 where not a.archived and a.quantity-a.damaged<a.minimum_stock and s.is_active and s.deleted_at is null and p.is_active and p.deleted_at is null and (p.role='admin' or p.role='trainer' and p.school_id=a.school_id)
 on conflict do nothing;
 insert into public.staff_notifications(recipient_id,kind,title,target_id,dedupe_key)
 select p.id,'attendance','Attendance corrections awaiting review',p.id,'regularization-pending:'||run_day::text from public.staff_profiles p
 where p.role='admin' and p.is_active and p.deleted_at is null and exists(select 1 from public.attendance_regularizations where status='pending')
 on conflict do nothing;
 insert into public.staff_notifications(recipient_id,kind,title,target_id,dedupe_key)
 select p.id,'leave','Leave requests awaiting review',p.id,'leave-pending:'||run_day::text from public.staff_profiles p
 where p.role='admin' and p.is_active and p.deleted_at is null and exists(select 1 from public.leave_requests where status='pending' and deleted_at is null)
 on conflict do nothing;
 return n;
end$$;

alter table public.push_delivery_log add column receipt_status text check(receipt_status in ('provider_accepted','provider_failed','expired'));
alter table public.push_delivery_log add column receipt_checked_at timestamptz;
create index push_receipt_pending_idx on public.push_delivery_log(claimed_at) where status='accepted' and ticket_id is not null and receipt_status is null;
commit;
