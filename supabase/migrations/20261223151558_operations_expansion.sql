-- Additive expansion. New records remain protected by the existing staff/MFA gate.
begin;

create table public.lab_assets (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.schools(id) on delete restrict,
 asset_tag text not null check(length(trim(asset_tag)) between 1 and 80),
 name text not null check(length(trim(name)) between 1 and 150),
 category text not null check(category in ('Robotics kits','Electronics','Computers','Tools','3D printing','Consumables','Other')),
 quantity integer not null check(quantity between 0 and 100000),
 damaged integer not null default 0 check(damaged>=0 and damaged<=quantity),
 minimum_stock integer not null default 0 check(minimum_stock between 0 and 100000),
 notes text not null default '' check(length(notes)<=1000),
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(school_id,asset_tag)
);
create index lab_assets_school_active_idx on public.lab_assets(school_id,archived,name);
create table public.lab_asset_history (
 id uuid primary key default gen_random_uuid(),
 asset_id uuid not null references public.lab_assets(id) on delete restrict,
 school_id uuid not null references public.schools(id) on delete restrict,
 actor_id uuid references public.staff_profiles(id) on delete set null,
 changed_at timestamptz not null default now(),
 quantity_before integer, damaged_before integer,
 quantity_after integer not null, damaged_after integer not null,
 notes text not null, archived boolean not null
);
create index lab_asset_history_asset_date_idx on public.lab_asset_history(asset_id,changed_at desc);
create index lab_asset_history_school_idx on public.lab_asset_history(school_id);
create index lab_asset_history_actor_idx on public.lab_asset_history(actor_id);
alter table public.lab_assets enable row level security;
alter table public.lab_asset_history enable row level security;
revoke all on public.lab_assets,public.lab_asset_history from public,anon,authenticated;
grant select on public.lab_assets,public.lab_asset_history to authenticated;
grant insert(school_id,asset_tag,name,category,quantity,damaged,minimum_stock,notes) on public.lab_assets to authenticated;
grant update(name,category,quantity,damaged,minimum_stock,notes,archived) on public.lab_assets to authenticated;
create policy lab_assets_read on public.lab_assets for select to authenticated using(cyient_private.can_manage_roster(school_id));
create policy lab_assets_add on public.lab_assets for insert to authenticated with check((select cyient_private.current_staff_role())='admin' and exists(select 1 from public.schools s where s.id=school_id and s.is_active and s.deleted_at is null));
create policy lab_assets_admin_edit on public.lab_assets for update to authenticated using((select cyient_private.current_staff_role())='admin') with check((select cyient_private.current_staff_role())='admin' and exists(select 1 from public.schools s where s.id=school_id and s.is_active and s.deleted_at is null));
create policy lab_asset_history_read on public.lab_asset_history for select to authenticated using(cyient_private.can_manage_roster(school_id));
create function cyient_private.record_asset_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.lab_asset_history(asset_id,school_id,actor_id,quantity_after,damaged_after,notes,archived)
  values(new.id,new.school_id,cyient_private.current_staff_id(),new.quantity,new.damaged,new.notes,new.archived);
 else
  insert into public.lab_asset_history(asset_id,school_id,actor_id,quantity_before,damaged_before,quantity_after,damaged_after,notes,archived)
  values(new.id,new.school_id,cyient_private.current_staff_id(),old.quantity,old.damaged,new.quantity,new.damaged,new.notes,new.archived);
 end if;
 return new;
end $$;
revoke all on function cyient_private.record_asset_change() from public,anon,authenticated;
-- History insert references the new asset, so write after INSERT. Stamp update in a separate before trigger.
create function cyient_private.stamp_lab_asset() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=clock_timestamp();return new;end$$;
revoke all on function cyient_private.stamp_lab_asset() from public,anon,authenticated;
create trigger lab_asset_stamp before update on public.lab_assets for each row execute function cyient_private.stamp_lab_asset();
create trigger lab_asset_history_record after insert or update on public.lab_assets for each row execute function cyient_private.record_asset_change();

create table public.student_assessments (
 id uuid primary key,
 school_id uuid not null references public.schools(id) on delete restrict,
 student_id uuid not null references public.students(id) on delete restrict,
 class_id uuid not null references public.classes(id) on delete restrict,
 assessed_by uuid references public.staff_profiles(id) on delete set null default cyient_private.current_staff_id(),
 assessed_on date not null,
 skill text not null check(skill in ('Electronics','Programming','Mechanical design','Robotics','Problem solving','Teamwork','Lab safety')),
 score smallint not null check(score between 1 and 5),
 remarks text not null default '' check(length(remarks)<=1000),
 student_name text not null default '',
 class_name text not null default '',
 created_at timestamptz not null default now(),
 unique(student_id,assessed_on,skill)
);
create index student_assessment_school_date_idx on public.student_assessments(school_id,assessed_on desc,id);
create index student_assessment_class_idx on public.student_assessments(class_id);
create index student_assessment_actor_idx on public.student_assessments(assessed_by);
alter table public.student_assessments enable row level security;
revoke all on public.student_assessments from public,anon,authenticated;
grant select on public.student_assessments to authenticated;
grant insert(id,school_id,student_id,class_id,assessed_on,skill,score,remarks) on public.student_assessments to authenticated;
create policy assessment_read on public.student_assessments for select to authenticated using(cyient_private.can_manage_roster(school_id));
create policy assessment_insert on public.student_assessments for insert to authenticated with check(
 cyient_private.can_manage_roster(school_id) and assessed_by=(select cyient_private.current_staff_id())
 and assessed_on <= (now() at time zone 'Asia/Kolkata')::date
 and exists(select 1 from public.schools s where s.id=school_id and s.is_active and s.deleted_at is null)
 and exists(select 1 from public.students s join public.classes c on c.id=s.class_id where s.id=student_id and s.school_id=student_assessments.school_id and s.class_id=student_assessments.class_id and s.is_active and s.deleted_at is null and c.school_id=s.school_id and c.is_active and c.deleted_at is null));
create function cyient_private.assessment_snapshot() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 select s.full_name,c.name into new.student_name,new.class_name from public.students s join public.classes c on c.id=s.class_id where s.id=new.student_id and c.id=new.class_id and s.school_id=new.school_id;
 if not found then raise exception 'Select a student currently enrolled in this class'; end if;
 return new;
end$$;
revoke all on function cyient_private.assessment_snapshot() from public,anon,authenticated;
create trigger assessment_snapshot before insert on public.student_assessments for each row execute function cyient_private.assessment_snapshot();

create table public.student_class_history (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.students(id) on delete restrict,
 school_id uuid not null references public.schools(id) on delete restrict,
 from_class_id uuid not null references public.classes(id) on delete restrict,
 to_class_id uuid not null references public.classes(id) on delete restrict,
 student_name text not null, from_class_name text not null,to_class_name text not null,
 academic_year integer not null check(academic_year between 2000 and 2100),
 promoted_by uuid references public.staff_profiles(id) on delete set null default cyient_private.current_staff_id(),
 promoted_at timestamptz not null default now(),
 unique(student_id,academic_year), check(from_class_id<>to_class_id)
);
create index student_class_history_school_year_idx on public.student_class_history(school_id,academic_year desc);
create index student_class_history_from_class_idx on public.student_class_history(from_class_id);
create index student_class_history_to_class_idx on public.student_class_history(to_class_id);
create index student_class_history_actor_idx on public.student_class_history(promoted_by);
alter table public.student_class_history enable row level security;
revoke all on public.student_class_history from public,anon,authenticated;
grant select on public.student_class_history to authenticated;
grant insert(student_id,school_id,from_class_id,to_class_id,student_name,from_class_name,to_class_name,academic_year) on public.student_class_history to authenticated;
create policy promotion_read on public.student_class_history for select to authenticated using(cyient_private.can_manage_roster(school_id));
create policy promotion_insert on public.student_class_history for insert to authenticated with check((select cyient_private.current_staff_role())='admin' and promoted_by=(select cyient_private.current_staff_id()));
create function public.promote_students(target_school uuid,source_class uuid,target_class uuid,year_start integer,student_ids uuid[]) returns integer
language plpgsql security invoker set search_path='' as $$
declare n integer; from_name text; to_name text;
begin
 if (select cyient_private.current_staff_role()) is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if source_class=target_class or year_start not between 2000 and 2100 or coalesce(cardinality(student_ids),0) not between 1 and 500 or (select count(distinct x) from unnest(student_ids) x)<>cardinality(student_ids) then raise exception 'Select a different destination class, academic year and students';end if;
 if not exists(select 1 from public.schools where id=target_school and is_active and deleted_at is null) then raise exception 'Choose an active school';end if;
 perform 1 from public.classes where id in(source_class,target_class) order by id for update;
 select name into from_name from public.classes where id=source_class and school_id=target_school and is_active and deleted_at is null;
 select name into to_name from public.classes where id=target_class and school_id=target_school and is_active and deleted_at is null;
 if from_name is null or to_name is null then raise exception 'Classes must belong to the same active school';end if;
 perform 1 from public.students where id=any(student_ids) order by id for update;
 select count(*) into n from public.students where id=any(student_ids) and school_id=target_school and class_id=source_class and is_active and deleted_at is null;
 if n<>cardinality(student_ids) then
  if (select count(*) from public.student_class_history h where h.student_id=any(student_ids) and h.school_id=target_school and h.from_class_id=source_class and h.to_class_id=target_class and h.academic_year=year_start)=cardinality(student_ids) then return cardinality(student_ids);end if;
  raise exception 'Student roster changed. Refresh before promoting.';
 end if;
 if exists(select 1 from public.student_class_history where student_id=any(student_ids) and academic_year>=year_start) then raise exception 'Academic year must follow the latest recorded promotion';end if;
 if exists(select 1 from public.students s join public.students t on t.school_id=s.school_id and t.class_id=target_class and t.deleted_at is null and t.is_active and lower(trim(t.roll_number))=lower(trim(s.roll_number)) where s.id=any(student_ids) and nullif(trim(s.roll_number),'') is not null) then raise exception 'Destination class already has a matching roll number';end if;
 if exists(select 1 from public.students s where s.id=any(student_ids) and nullif(trim(s.roll_number),'') is not null group by lower(trim(s.roll_number)) having count(*)>1) then raise exception 'Selected students have duplicate roll numbers';end if;
 insert into public.student_class_history(student_id,school_id,from_class_id,to_class_id,student_name,from_class_name,to_class_name,academic_year)
 select id,school_id,source_class,target_class,full_name,from_name,to_name,year_start from public.students where id=any(student_ids);
 update public.students set class_id=target_class,updated_at=now() where id=any(student_ids);
 return n;
end$$;
revoke all on function public.promote_students(uuid,uuid,uuid,integer,uuid[]) from public,anon,authenticated;
grant execute on function public.promote_students(uuid,uuid,uuid,integer,uuid[]) to authenticated;

-- CSV import is atomic: reject duplicate rolls, never silently overwrite a student.
create function public.import_class_roster(target_school uuid,target_class uuid,roster jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 if (select cyient_private.current_staff_role()) is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if jsonb_typeof(roster) is distinct from 'array' then raise exception 'Invalid roster';end if;
 n=jsonb_array_length(roster);if n not between 1 and 500 then raise exception 'Import 1 to 500 students at a time';end if;
 perform 1 from public.classes c join public.schools s on s.id=c.school_id where c.id=target_class and c.school_id=target_school and c.is_active and c.deleted_at is null and s.is_active and s.deleted_at is null for update of c;
 if not found then raise exception 'Select an active school and class';end if;
 if exists(select 1 from jsonb_array_elements(roster) r where jsonb_typeof(r)<>'object' or nullif(trim(r->>'full_name'),'') is null or length(trim(r->>'full_name'))>150 or nullif(trim(r->>'roll_number'),'') is null or length(trim(r->>'roll_number'))>50) then raise exception 'Every row needs a name and roll number';end if;
 if (select count(distinct lower(trim(r->>'roll_number'))) from jsonb_array_elements(roster) r)<>n then raise exception 'Duplicate roll numbers in CSV';end if;
 if exists(select 1 from public.students s join jsonb_array_elements(roster) r on lower(trim(s.roll_number))=lower(trim(r->>'roll_number')) where s.school_id=target_school and s.class_id=target_class and s.deleted_at is null) then raise exception 'A roll number already exists in this class';end if;
 insert into public.students(school_id,class_id,full_name,roll_number) select target_school,target_class,trim(r->>'full_name'),trim(r->>'roll_number') from jsonb_array_elements(roster) r;
 return n;
end$$;
revoke all on function public.import_class_roster(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.import_class_roster(uuid,uuid,jsonb) to authenticated;

alter table public.issue_reports add column priority text not null default 'normal' check(priority in ('low','normal','high','urgent')),
 add column due_on date,add column assigned_provider_id uuid references public.staff_profiles(id) on delete set null;
create index issue_priority_status_idx on public.issue_reports(priority,status,due_on) where deleted_at is null;
create index issue_assigned_provider_idx on public.issue_reports(assigned_provider_id);
create function cyient_private.issue_triage_defaults() returns trigger language plpgsql security definer set search_path='' as $$
declare prefix text:=new.school_id::text||'/'||(select auth.uid())::text||'/';
begin
 if auth.uid() is not null and (
  length(trim(new.description)) not between 1 and 5000
  or coalesce(cardinality(new.before_photo_urls),0)>5
  or (select count(distinct p) from unnest(new.before_photo_urls) p)<>coalesce(cardinality(new.before_photo_urls),0)
  or exists(select 1 from unnest(new.before_photo_urls) p where p is null or left(p,length(prefix)) is distinct from prefix
   or substring(p from length(prefix)+1)!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
   or not exists(select 1 from storage.objects o where o.bucket_id='issue-photos' and o.name=p and o.owner_id=(select auth.uid())::text
    and o.metadata->>'mimetype'=case when right(p,4)='.jpg' then 'image/jpeg' when right(p,4)='.png' then 'image/png' when right(p,5)='.webp' then 'image/webp' end
    and case when jsonb_typeof(o.metadata->'size')='number' then (o.metadata->>'size')::numeric between 1 and 5242880 else false end))
 ) then raise exception 'Upload valid before photos for this report';end if;
 new.service_provider_id=null;new.after_photo_urls=array[]::text[];new.rejection_reason=null;
 new.current_approval_stage='service_provider';new.created_at=now();new.updated_at=now();
 new.priority=case when new.category='safety' then 'urgent' else 'normal' end;
 new.due_on=null;new.assigned_provider_id=null;return new;
end $$;
revoke all on function cyient_private.issue_triage_defaults() from public,anon,authenticated;
create trigger issue_triage_defaults before insert on public.issue_reports for each row execute function cyient_private.issue_triage_defaults();
create function cyient_private.set_issue_triage(target_issue uuid,new_priority text,new_due date,new_provider uuid) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or (select cyient_private.current_staff_role()) is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if new_priority is null or new_priority not in ('low','normal','high','urgent') then raise exception 'Invalid priority';end if;
 if new_provider is not null and not exists(select 1 from public.staff_profiles where id=new_provider and role='service_provider' and is_active and deleted_at is null) then raise exception 'Select an active service provider';end if;
 update public.issue_reports set priority=new_priority,due_on=new_due,assigned_provider_id=new_provider,updated_at=now() where id=target_issue and deleted_at is null and status not in('approved','rejected');
 if not found then raise exception 'Issue is no longer open';end if;
 return target_issue;
end$$;
revoke all on function cyient_private.set_issue_triage(uuid,text,date,uuid) from public,anon,authenticated;
grant execute on function cyient_private.set_issue_triage(uuid,text,date,uuid) to authenticated;
create function public.set_issue_triage(target_issue uuid,new_priority text,new_due date,new_provider uuid) returns uuid language sql security invoker set search_path='' as $$select cyient_private.set_issue_triage(target_issue,new_priority,new_due,new_provider)$$;
revoke all on function public.set_issue_triage(uuid,text,date,uuid) from public,anon,authenticated;
grant execute on function public.set_issue_triage(uuid,text,date,uuid) to authenticated;

-- Durable, private inbox. Notifications contain no student, school, or staff names.
create table public.staff_notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.staff_profiles(id) on delete cascade,
 kind text not null check(kind in ('issue','leave','attendance')),
 title text not null check(length(title)<=120),
 target_id uuid not null,
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index staff_notifications_recipient_date_idx on public.staff_notifications(recipient_id,created_at desc,id);
create index staff_notifications_unread_idx on public.staff_notifications(recipient_id) where read_at is null;
alter table public.staff_notifications enable row level security;
revoke all on public.staff_notifications from public,anon,authenticated;
grant select on public.staff_notifications to authenticated;
grant update(read_at) on public.staff_notifications to authenticated;
create policy inbox_own_read on public.staff_notifications for select to authenticated using(recipient_id=(select cyient_private.current_staff_id()));
create policy inbox_own_mark on public.staff_notifications for update to authenticated using(recipient_id=(select cyient_private.current_staff_id())) with check(recipient_id=(select cyient_private.current_staff_id()));
create function cyient_private.notify_staff_event() returns trigger language plpgsql security definer set search_path='' as $$
declare event_title text;event_kind text;
begin
 if tg_table_name='issue_reports' then
  if tg_op='UPDATE' and new.status is not distinct from old.status and new.assigned_provider_id is not distinct from old.assigned_provider_id and new.priority is not distinct from old.priority and new.due_on is not distinct from old.due_on then return new;end if;
  event_kind='issue'; event_title=case when tg_op='INSERT' then 'New issue reported' else 'Issue updated' end;
  insert into public.staff_notifications(recipient_id,kind,title,target_id)
  select p.id,event_kind,event_title,new.id from public.staff_profiles p where p.is_active and p.deleted_at is null and p.id is distinct from cyient_private.current_staff_id()
   and (p.role='admin' or (p.role='trainer' and p.school_id=new.school_id and new.status in('pending_teacher_approval','approved','rejected')) or (p.role='service_provider' and (new.assigned_provider_id is null or new.assigned_provider_id=p.id) and new.status not in('approved','rejected')));
 else
  if tg_op='UPDATE' and new.status is not distinct from old.status then return new;end if;
  event_kind=case when tg_table_name='leave_requests' then 'leave' else 'attendance' end;
  event_title=case when tg_op='INSERT' then case when event_kind='leave' then 'New leave request' else 'New attendance regularization' end else case when event_kind='leave' then 'Leave request updated' else 'Attendance request updated' end end;
  insert into public.staff_notifications(recipient_id,kind,title,target_id) select p.id,event_kind,event_title,new.id from public.staff_profiles p where p.is_active and p.deleted_at is null and p.id is distinct from cyient_private.current_staff_id() and ((tg_op='INSERT' and p.role='admin') or (tg_op='UPDATE' and p.id=new.trainer_id));
 end if;
 return new;
end$$;
revoke all on function cyient_private.notify_staff_event() from public,anon,authenticated;
create trigger issue_inbox_event after insert or update on public.issue_reports for each row execute function cyient_private.notify_staff_event();
create trigger leave_inbox_event after insert or update on public.leave_requests for each row execute function cyient_private.notify_staff_event();
create trigger regularization_inbox_event after insert or update on public.attendance_regularizations for each row execute function cyient_private.notify_staff_event();
-- Device opt-in, never visible to another staff member. Dispatch is service-only.
create table public.push_devices (
 id uuid primary key default gen_random_uuid(),
 staff_id uuid not null references public.staff_profiles(id) on delete cascade default cyient_private.current_staff_id(),
 token text not null unique check(token ~ '^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$' and length(token)<=200),
 enabled boolean not null default true,
 registered_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index push_devices_staff_idx on public.push_devices(staff_id);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public,anon,authenticated;
grant select on public.push_devices to authenticated;
grant insert(token) on public.push_devices to authenticated;
grant update(enabled) on public.push_devices to authenticated;
grant delete on public.push_devices to authenticated;
create policy push_device_select on public.push_devices for select to authenticated using(staff_id=(select cyient_private.current_staff_id()));
create policy push_device_insert on public.push_devices for insert to authenticated with check(staff_id=(select cyient_private.current_staff_id()));
create policy push_device_update on public.push_devices for update to authenticated using(staff_id=(select cyient_private.current_staff_id())) with check(staff_id=(select cyient_private.current_staff_id()));
create policy push_device_delete on public.push_devices for delete to authenticated using(staff_id=(select cyient_private.current_staff_id()));
create table public.push_delivery_log (
 notification_id uuid not null references public.staff_notifications(id) on delete cascade,
 device_id uuid not null references public.push_devices(id) on delete cascade,
 claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in('claimed','accepted','failed')),
 ticket_id text,
 primary key(notification_id,device_id)
);
create index push_delivery_device_idx on public.push_delivery_log(device_id);
alter table public.push_delivery_log enable row level security;
revoke all on public.push_delivery_log from public,anon,authenticated;
grant select,insert,update on public.push_delivery_log to service_role;
grant select,update on public.push_devices to service_role;
grant select on public.staff_notifications,public.staff_profiles to service_role;
create function public.claim_push_notifications(batch_size integer default 100) returns table(notification_id uuid,device_id uuid,token text,kind text)
language sql security invoker set search_path='' as $$
 with candidates as (
  select n.id notification_id,d.id device_id,d.token,n.kind
  from public.staff_notifications n join public.push_devices d on d.staff_id=n.recipient_id join public.staff_profiles p on p.id=d.staff_id
  where d.enabled and p.is_active and p.deleted_at is null and n.read_at is null and n.created_at>=d.registered_at and n.created_at>now()-interval '24 hours'
  and not exists(select 1 from public.push_delivery_log l where l.notification_id=n.id and l.device_id=d.id)
  order by n.created_at limit greatest(1,least(coalesce(batch_size,100),100))
 ), claimed as (
  insert into public.push_delivery_log(notification_id,device_id) select c.notification_id,c.device_id from candidates c
  on conflict do nothing returning push_delivery_log.notification_id,push_delivery_log.device_id
 )
 select c.notification_id,c.device_id,c.token,c.kind from candidates c join claimed l on l.notification_id=c.notification_id and l.device_id=c.device_id
$$;
revoke all on function public.claim_push_notifications(integer) from public,anon,authenticated;
grant execute on function public.claim_push_notifications(integer) to service_role;
commit;
