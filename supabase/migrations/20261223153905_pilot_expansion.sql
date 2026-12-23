begin;
-- Aggregate-only delegated roles: no legacy school_id, no student or GPS rows.
alter table public.staff_profiles drop constraint staff_profiles_role_check;
alter table public.staff_profiles add constraint staff_profiles_role_check check(role in ('admin','trainer','service_provider','school_coordinator','regional_manager'));
alter table public.staff_profiles add constraint oversight_no_legacy_school check(role not in ('school_coordinator','regional_manager') or school_id is null);
create table public.oversight_school_assignments(
 staff_id uuid not null references public.staff_profiles(id) on delete cascade,
 school_id uuid not null references public.schools(id) on delete cascade,
 assigned_at timestamptz not null default now(),
 primary key(staff_id,school_id)
);
create index oversight_assignment_school_idx on public.oversight_school_assignments(school_id);
alter table public.oversight_school_assignments enable row level security;
revoke all on public.oversight_school_assignments from public,anon,authenticated;
grant select on public.oversight_school_assignments to authenticated;
create policy oversight_assignment_read on public.oversight_school_assignments for select to authenticated using((select cyient_private.current_staff_role())='admin' or staff_id=(select cyient_private.current_staff_id()));
create function cyient_private.can_view_school_summary(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(cyient_private.current_staff_role()='admin' or (
 cyient_private.current_staff_role() in ('school_coordinator','regional_manager') and exists(select 1 from public.oversight_school_assignments a where a.school_id=target and a.staff_id=cyient_private.current_staff_id())
 and exists(select 1 from public.schools s where s.id=target and s.is_active and s.deleted_at is null)),false)
$$;
revoke all on function cyient_private.can_view_school_summary(uuid) from public,anon,authenticated;
grant execute on function cyient_private.can_view_school_summary(uuid) to authenticated;
create function cyient_private.save_oversight(target uuid,role_name text,school_ids uuid[],active boolean,new_name text default null,new_email text default null,new_user uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; n integer;
begin
 if (select cyient_private.current_staff_role()) is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if role_name not in ('school_coordinator','regional_manager') or active is null or coalesce(cardinality(school_ids),0) not between 1 and 200 or (role_name='school_coordinator' and cardinality(school_ids)<>1) then raise exception 'Choose a valid role and school scope';end if;
 select count(*) into n from public.schools s where s.id=any(school_ids) and s.is_active and s.deleted_at is null;
 if n<>cardinality(school_ids) then raise exception 'Select distinct active schools';end if;
 if target is null then
  if new_user is null or length(trim(coalesce(new_name,''))) not between 1 and 150 or coalesce(new_email,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Account details required';end if;
  if exists(select 1 from public.staff_profiles where lower(email)=lower(new_email)) then raise exception 'Email already in use';end if;
  insert into public.staff_profiles(user_id,school_id,role,full_name,email,is_active) values(new_user,null,role_name,trim(new_name),lower(trim(new_email)),active) returning id into result;
 else
  update public.staff_profiles set role=role_name,is_active=active,updated_at=now() where id=target and role in ('school_coordinator','regional_manager') and deleted_at is null returning id into result;
  if result is null then raise exception 'Oversight account not found';end if;
 end if;
 delete from public.oversight_school_assignments where staff_id=result;
 insert into public.oversight_school_assignments(staff_id,school_id) select result,unnest(school_ids);
 return result;
end$$;
revoke all on function cyient_private.save_oversight(uuid,text,uuid[],boolean,text,text,uuid) from public,anon,authenticated;
grant execute on function cyient_private.save_oversight(uuid,text,uuid[],boolean,text,text,uuid) to authenticated;
create function public.save_oversight(target uuid,role_name text,school_ids uuid[],active boolean,new_name text default null,new_email text default null,new_user uuid default null) returns uuid language sql security invoker set search_path='' as $$select cyient_private.save_oversight(target,role_name,school_ids,active,new_name,new_email,new_user)$$;
revoke all on function public.save_oversight(uuid,text,uuid[],boolean,text,text,uuid) from public,anon,authenticated;
grant execute on function public.save_oversight(uuid,text,uuid[],boolean,text,text,uuid) to authenticated;

create table public.curriculum_topics(
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete restrict,
 class_id uuid not null references public.classes(id) on delete restrict,
 academic_year integer not null check(academic_year between 2000 and 2099),
 title text not null check(length(trim(title)) between 1 and 150),
 objective text not null default '' check(length(objective)<=1000),
 planned_minutes int not null default 45 check(planned_minutes between 1 and 1440),
 sequence_no int not null default 1 check(sequence_no between 1 and 999),
 status text not null default 'planned' check(status in ('planned','in_progress','completed')),
 evidence_session_id uuid references public.robotics_sessions(id) on delete restrict,
 completed_by uuid references public.staff_profiles(id) on delete set null,
 completed_at timestamptz,
 archived boolean not null default false,
 updated_at timestamptz not null default now(),
 unique(class_id,academic_year,title),
 check((status='completed')=(evidence_session_id is not null and completed_at is not null))
);
create index curriculum_class_year_idx on public.curriculum_topics(school_id,class_id,academic_year,archived,sequence_no);
create index curriculum_evidence_idx on public.curriculum_topics(evidence_session_id);
create index curriculum_actor_idx on public.curriculum_topics(completed_by);
alter table public.curriculum_topics enable row level security;
revoke all on public.curriculum_topics from public,anon,authenticated;
grant select on public.curriculum_topics to authenticated;
grant insert(school_id,class_id,academic_year,title,objective,planned_minutes,sequence_no) on public.curriculum_topics to authenticated;
grant update(title,objective,planned_minutes,sequence_no,archived) on public.curriculum_topics to authenticated;
create policy curriculum_read on public.curriculum_topics for select to authenticated using(cyient_private.can_manage_roster(school_id));
create policy curriculum_create on public.curriculum_topics for insert to authenticated with check((select cyient_private.current_staff_role())='admin' and exists(select 1 from public.classes c where c.id=class_id and c.school_id=curriculum_topics.school_id and c.is_active and c.deleted_at is null) and exists(select 1 from public.schools s where s.id=curriculum_topics.school_id and s.is_active and s.deleted_at is null));
create policy curriculum_edit on public.curriculum_topics for update to authenticated using((select cyient_private.current_staff_role())='admin') with check((select cyient_private.current_staff_role())='admin');
create function cyient_private.stamp_curriculum() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=clock_timestamp();return new;end$$;
revoke all on function cyient_private.stamp_curriculum() from public,anon,authenticated;
create trigger curriculum_stamp before update on public.curriculum_topics for each row execute function cyient_private.stamp_curriculum();
create function cyient_private.advance_curriculum(topic_id uuid,next_status text,session_id uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare t public.curriculum_topics%rowtype;a text:=cyient_private.current_staff_role();
begin
 if a not in ('admin','trainer') or a is null then raise exception 'Curriculum access required';end if;
 select * into t from public.curriculum_topics where id=topic_id for update;
 if not found or not cyient_private.can_manage_roster(t.school_id) or t.archived then raise exception 'Topic not available';end if;
 if not exists(select 1 from public.schools where id=t.school_id and is_active and deleted_at is null) then raise exception 'School is not active';end if;
 if t.status='completed' then if next_status='completed' and t.evidence_session_id=session_id then return t.id;end if;raise exception 'Completed topics retain their evidence';end if;
 if next_status='in_progress' and session_id is null then update public.curriculum_topics set status=next_status where id=t.id;
 elsif next_status='completed' and exists(select 1 from public.robotics_sessions r where r.id=session_id and r.school_id=t.school_id and r.class_id=t.class_id and r.session_date between make_date(t.academic_year,6,1) and make_date(t.academic_year+1,5,31)) then
 update public.curriculum_topics set status='completed',evidence_session_id=session_id,completed_by=cyient_private.current_staff_id(),completed_at=now() where id=t.id;
 else raise exception 'Select a completed session for this class and academic year';end if;
 return t.id;
end$$;
revoke all on function cyient_private.advance_curriculum(uuid,text,uuid) from public,anon,authenticated;
grant execute on function cyient_private.advance_curriculum(uuid,text,uuid) to authenticated;
create function public.advance_curriculum(topic_id uuid,next_status text,session_id uuid default null) returns uuid language sql security invoker set search_path='' as $$select cyient_private.advance_curriculum(topic_id,next_status,session_id)$$;
revoke all on function public.advance_curriculum(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.advance_curriculum(uuid,text,uuid) to authenticated;

-- Only aggregates, never names of students/trainers, contacts, issue text, GPS or proofs.
create function cyient_private.school_metrics(school uuid,start_day date,end_day date) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'students',(select count(*) from public.students s where s.school_id=school and s.is_active and s.deleted_at is null),
 'classes',(select count(*) from public.classes c where c.school_id=school and c.is_active and c.deleted_at is null),
 'trainers',(select count(*) from public.staff_profiles p where p.school_id=school and p.role='trainer' and p.is_active and p.deleted_at is null),
 'sessions',(select count(*) from public.robotics_sessions r where r.school_id=school and r.session_date between start_day and end_day),
 'minutes',(select coalesce(sum(r.duration_minutes),0) from public.robotics_sessions r where r.school_id=school and r.session_date between start_day and end_day),
 'present',(select coalesce(sum(r.present_count+r.late_count),0) from public.robotics_sessions r where r.school_id=school and r.session_date between start_day and end_day),
 'marks',(select coalesce(sum(r.present_count+r.late_count+r.absent_count),0) from public.robotics_sessions r where r.school_id=school and r.session_date between start_day and end_day),
 'open_issues',(select count(*) from public.issue_reports i where i.school_id=school and i.deleted_at is null and i.status not in ('approved','rejected')),
 'overdue_issues',(select count(*) from public.issue_reports i where i.school_id=school and i.deleted_at is null and i.status not in ('approved','rejected','resolved','pending_teacher_approval','pending_admin_approval') and i.due_on<(now() at time zone 'Asia/Kolkata')::date),
 'low_stock',(select count(*) from public.lab_assets a where a.school_id=school and not a.archived and a.quantity-a.damaged<a.minimum_stock),
 'curriculum_total',(select count(*) from public.curriculum_topics t where t.school_id=school and not t.archived and t.academic_year=extract(year from end_day)::int-case when extract(month from end_day)<6 then 1 else 0 end),
 'curriculum_completed',(select count(*) from public.curriculum_topics t where t.school_id=school and not t.archived and t.status='completed' and t.academic_year=extract(year from end_day)::int-case when extract(month from end_day)<6 then 1 else 0 end))
$$;
revoke all on function cyient_private.school_metrics(uuid,date,date) from public,anon,authenticated;
create function cyient_private.scoped_school_summary(start_day date,end_day date) returns table(school_id uuid,school_name text,metrics jsonb) language plpgsql stable security definer set search_path='' as $$
begin
 if cyient_private.current_staff_role() not in ('admin','school_coordinator','regional_manager') or cyient_private.current_staff_role() is null then raise exception 'Oversight access required';end if;
 if start_day is null or end_day is null or end_day<start_day or end_day-start_day>366 or end_day>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Select a valid date range';end if;
 return query select s.id,s.name,cyient_private.school_metrics(s.id,start_day,end_day) from public.schools s where s.is_active and s.deleted_at is null and cyient_private.can_view_school_summary(s.id) order by s.name,s.id;
end$$;
revoke all on function cyient_private.scoped_school_summary(date,date) from public,anon,authenticated;
grant execute on function cyient_private.scoped_school_summary(date,date) to authenticated;
create function public.scoped_school_summary(start_day date,end_day date) returns table(school_id uuid,school_name text,metrics jsonb) language sql stable security invoker set search_path='' as $$select * from cyient_private.scoped_school_summary(start_day,end_day)$$;
revoke all on function public.scoped_school_summary(date,date) from public,anon,authenticated;
grant execute on function public.scoped_school_summary(date,date) to authenticated;

create table public.school_report_snapshots(
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete restrict,
 school_name text not null,
 frequency text not null check(frequency in ('weekly','monthly')),
 from_day date not null,to_day date not null check(to_day>=from_day),
 metrics jsonb not null,
 generated_at timestamptz not null default now(),
 unique(school_id,frequency,from_day)
);
create index school_report_date_idx on public.school_report_snapshots(to_day desc,id);
alter table public.school_report_snapshots enable row level security;
revoke all on public.school_report_snapshots from public,anon,authenticated;
grant select on public.school_report_snapshots to authenticated;
create policy reports_scoped_read on public.school_report_snapshots for select to authenticated using(cyient_private.can_view_school_summary(school_id));
alter table public.staff_notifications drop constraint staff_notifications_kind_check;
alter table public.staff_notifications add constraint staff_notifications_kind_check check(kind in ('issue','leave','attendance','report','inventory'));
alter table public.staff_notifications add column dedupe_key text;
create unique index staff_notifications_dedupe_idx on public.staff_notifications(recipient_id,dedupe_key) where dedupe_key is not null;
-- Scheduled service-only worker. Uses local India calendar; immutable period snapshots.
create function cyient_private.generate_scheduled_updates(run_day date default (now() at time zone 'Asia/Kolkata')::date) returns integer language plpgsql security definer set search_path='' as $$
declare wk date:=run_day-(extract(isodow from run_day)::int-1);mo date:=date_trunc('month',run_day)::date;n integer:=0;
begin
 if run_day is null or run_day>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Invalid run date';end if;
 with periods as (select 'weekly'::text freq,wk-7 f,wk-1 t union all select 'monthly', (mo-interval '1 month')::date,mo-1),made as (
 insert into public.school_report_snapshots(school_id,school_name,frequency,from_day,to_day,metrics)
 select s.id,s.name,p.freq,p.f,p.t,cyient_private.school_metrics(s.id,p.f,p.t) from public.schools s cross join periods p where s.is_active and s.deleted_at is null
 on conflict(school_id,frequency,from_day) do nothing returning id,school_id,frequency,from_day)
 insert into public.staff_notifications(recipient_id,kind,title,target_id,dedupe_key)
 select a.id,'report',case when made.frequency='weekly' then 'Weekly school report ready' else 'Monthly school report ready' end,made.id,'report:'||made.id::text from made cross join public.staff_profiles a
 where a.is_active and a.deleted_at is null and (a.role='admin' or (a.role in ('school_coordinator','regional_manager') and exists(select 1 from public.oversight_school_assignments x where x.staff_id=a.id and x.school_id=made.school_id)))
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
revoke all on function cyient_private.generate_scheduled_updates(date) from public,anon,authenticated;
-- service-only wrapper, used by cron as postgres.
create function public.generate_scheduled_updates() returns integer language sql security invoker set search_path='' as $$select cyient_private.generate_scheduled_updates()$$;
revoke all on function public.generate_scheduled_updates() from public,anon,authenticated;
grant execute on function cyient_private.generate_scheduled_updates(date),public.generate_scheduled_updates() to service_role;
commit;
