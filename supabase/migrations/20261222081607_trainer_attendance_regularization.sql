-- Uniform shift and month-end approvals. Keep physical punches and corrections independent.
alter table public.trainer_attendance
  add column check_out_latitude double precision,
  add column check_out_longitude double precision,
  add column check_out_distance_meters double precision,
  add column check_out_accuracy_meters double precision,
  add column attendance_date date generated always as ((coalesce(check_in_time,check_out_time,created_at) at time zone 'Asia/Kolkata')::date) stored;
create unique index trainer_attendance_day_school_unique on public.trainer_attendance(trainer_id,school_id,attendance_date);
create index trainer_attendance_school_day_idx on public.trainer_attendance(school_id,attendance_date);

-- Direct Data API requests receive exactly the same server-side validation as the UI.
create or replace function cyient_private.guard_trainer_attendance() returns trigger
language plpgsql security definer set search_path='' as $$
declare s public.schools%rowtype; captured timestamptz:=clock_timestamp(); d date:=(captured at time zone 'Asia/Kolkata')::date;
 lat double precision; lng double precision; acc double precision; distance double precision; checkout boolean; actor uuid:=cyient_private.current_staff_id();
begin
 if auth.uid() is null then return new; end if;
 if cyient_private.current_staff_role() is distinct from 'trainer' or new.trainer_id is distinct from actor
   or cyient_private.current_staff_school() is distinct from new.school_id then raise exception 'Attendance actor mismatch';end if;
 select * into s from public.schools where id=new.school_id and is_active and deleted_at is null;
 if not found then raise exception 'Active school required';end if;
 if tg_op='UPDATE' then
  if old.check_out_time is not null or old.check_in_time is null or old.attendance_date<>d or new.check_out_time is null then raise exception 'Only today’s open attendance can be clocked out';end if;
  if (to_jsonb(new)-array['check_out_time','check_out_latitude','check_out_longitude','check_out_accuracy_meters','check_out_distance_meters','attendance_date','updated_at'])
     is distinct from (to_jsonb(old)-array['check_out_time','check_out_latitude','check_out_longitude','check_out_accuracy_meters','check_out_distance_meters','attendance_date','updated_at']) then
    raise exception 'Original clock-in cannot be changed';end if;
  checkout:=true;
 else
  checkout:=new.check_in_time is null and new.check_out_time is not null;
  if new.check_in_time is not null and new.check_out_time is not null then raise exception 'Record one punch at a time';end if;
  if exists(select 1 from public.trainer_attendance a where a.trainer_id=actor and a.school_id=new.school_id and a.attendance_date=d) then raise exception 'Already checked in today';end if;
  new.created_at:=captured;new.updated_at:=captured;
  new.idempotency_key:='checkin_'||actor::text||'_'||new.school_id::text||'_'||d::text;
  new.synced_at:=null;
 end if;
 if checkout then lat:=new.check_out_latitude;lng:=new.check_out_longitude;acc:=new.check_out_accuracy_meters;
 else lat:=new.check_in_latitude;lng:=new.check_in_longitude;acc:=new.gps_accuracy_meters;end if;
 if new.gps_permission_denied or new.is_mock_location or new.mock_location_suspected or lat is null or lng is null or acc is null
  or not(lat between -90 and 90 and lng between -180 and 180 and acc between 0 and s.max_gps_accuracy_meters) then raise exception 'A valid location near the assigned school is required';end if;
 distance:=6371000*2*asin(least(1::double precision,sqrt(greatest(0::double precision,
  power(sin(radians(lat-s.latitude)/2),2)+cos(radians(s.latitude))*cos(radians(lat))*power(sin(radians(lng-s.longitude)/2),2)))));
 if distance>s.geofence_radius_meters then raise exception 'Outside school geofence';end if;
 if checkout then
  new.check_out_time:=captured;new.check_out_distance_meters:=distance;
  if tg_op='INSERT' then
   new.check_in_time:=null;new.check_in_latitude:=null;new.check_in_longitude:=null;new.gps_accuracy_meters:=null;new.check_in_distance_meters:=null;new.status:='absent';
  end if;
 else
  new.check_in_time:=captured;new.check_in_distance_meters:=distance;
  new.check_out_time:=null;new.check_out_latitude:=null;new.check_out_longitude:=null;new.check_out_distance_meters:=null;new.check_out_accuracy_meters:=null;
  new.status:=case when (captured at time zone 'Asia/Kolkata')::time>time '09:30' then 'late' else 'present' end;
 end if;
 new.geofence_violation:=false;
 return new;
end $$;
revoke all on function cyient_private.guard_trainer_attendance() from public,anon,authenticated;

-- Do not invent historical absences before the day the policy was introduced.
create table cyient_private.attendance_policy (
 singleton boolean primary key default true check(singleton),
 effective_on date not null default ((now() at time zone 'Asia/Kolkata')::date)
);
insert into cyient_private.attendance_policy(singleton) values(true);
alter table cyient_private.attendance_policy enable row level security;
revoke all on cyient_private.attendance_policy from public,anon,authenticated;

create table public.attendance_weekly_calendars (
 school_id uuid not null references public.schools(id) on delete cascade,
 effective_on date not null,
 working_days smallint[] not null check(cardinality(working_days) between 1 and 7 and working_days <@ array[1,2,3,4,5,6,7]::smallint[]),
 changed_by uuid references public.staff_profiles(id) on delete set null,
 changed_at timestamptz not null default now(),
 primary key(school_id,effective_on)
);
create table public.attendance_calendar_dates (
 school_id uuid not null references public.schools(id) on delete cascade,
 attendance_date date not null,
 is_working boolean not null,
 label text not null check(char_length(trim(label)) between 1 and 120),
 changed_by uuid references public.staff_profiles(id) on delete set null,
 changed_at timestamptz not null default now(),
 primary key(school_id,attendance_date)
);
create table public.attendance_regularizations (
 id uuid primary key,
 trainer_id uuid not null references public.staff_profiles(id) on delete restrict,
 school_id uuid not null references public.schools(id) on delete restrict,
 attendance_date date not null,
 category text not null check(category in ('late_arrival','early_departure','missed_in','missed_out','missed_both','multiple_exceptions','gps_technical','official_duty')),
 reason text not null check(char_length(trim(reason)) between 3 and 1500),
 requested_in timestamptz not null,
 requested_out timestamptz not null check(requested_out>requested_in),
 original_in timestamptz,
 original_out timestamptz,
 proof_path text,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted_at timestamptz not null default now(),
 reviewed_by uuid references public.staff_profiles(id) on delete set null,
 reviewed_at timestamptz,
 decision_note text,
 check((requested_in at time zone 'Asia/Kolkata')::date=attendance_date and (requested_out at time zone 'Asia/Kolkata')::date=attendance_date),
 check((status='pending')=(reviewed_at is null))
);
create unique index attendance_regularization_open_day on public.attendance_regularizations(trainer_id,school_id,attendance_date) where status in ('pending','approved');
create index attendance_regularization_school_day on public.attendance_regularizations(school_id,attendance_date);
create index attendance_regularization_trainer_day on public.attendance_regularizations(trainer_id,attendance_date);
create index attendance_regularization_reviewed_by on public.attendance_regularizations(reviewed_by);
alter table public.attendance_weekly_calendars enable row level security;
alter table public.attendance_calendar_dates enable row level security;
alter table public.attendance_regularizations enable row level security;
revoke all on public.attendance_weekly_calendars,public.attendance_calendar_dates,public.attendance_regularizations from public,anon,authenticated;
grant select on public.attendance_weekly_calendars,public.attendance_calendar_dates,public.attendance_regularizations to authenticated;
create policy attendance_weekly_admin_read on public.attendance_weekly_calendars for select to authenticated using((select cyient_private.current_staff_role())='admin');
create policy attendance_dates_admin_read on public.attendance_calendar_dates for select to authenticated using((select cyient_private.current_staff_role())='admin');
create policy attendance_request_read on public.attendance_regularizations for select to authenticated using((select cyient_private.current_staff_role())='admin' or ((select cyient_private.current_staff_role())='trainer' and trainer_id=(select cyient_private.current_staff_id())));
create index attendance_weekly_changed_by on public.attendance_weekly_calendars(changed_by);
create index attendance_dates_changed_by on public.attendance_calendar_dates(changed_by);

-- Attachments are private and bound to the trainer/request UUID. No public URL or overwrite.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('attendance-proof','attendance-proof',false,5242880,array['application/pdf','image/jpeg','image/png','image/webp']);
create policy attendance_proof_insert on storage.objects for insert to authenticated with check(
 bucket_id='attendance-proof' and (select cyient_private.current_staff_role())='trainer'
 and (storage.foldername(name))[1]=(select cyient_private.current_staff_id())::text
 and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/proof\.(pdf|jpg|png|webp)$'
 and not exists(select 1 from public.attendance_regularizations r where r.proof_path=name)
);
create policy attendance_proof_read on storage.objects for select to authenticated using(
 bucket_id='attendance-proof' and ((select cyient_private.current_staff_role())='admin'
 or ((select cyient_private.current_staff_role())='trainer' and (storage.foldername(name))[1]=(select cyient_private.current_staff_id())::text))
);
create policy attendance_proof_unattached_delete on storage.objects for delete to authenticated using(
 bucket_id='attendance-proof' and (select cyient_private.current_staff_role())='trainer'
 and (storage.foldername(name))[1]=(select cyient_private.current_staff_id())::text
 and not exists(select 1 from public.attendance_regularizations r where r.proof_path=name)
);

create function cyient_private.submit_attendance_regularization(request_id uuid,target_school uuid,day_date date,request_category text,reason_text text,proposed_in time,proposed_out time,attachment text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=cyient_private.current_staff_id(); captured timestamptz:=clock_timestamp(); today date:=(captured at time zone 'Asia/Kolkata')::date; raw public.trainer_attendance%rowtype; prior public.attendance_regularizations%rowtype; start_at timestamptz; end_at timestamptz;
begin
 if auth.uid() is null or actor is null or cyient_private.current_staff_role() is distinct from 'trainer' then raise exception 'Trainer access required';end if;
 if request_id is null or target_school is null or day_date is null or day_date>today
  or date_trunc('month',day_date::timestamp)<>date_trunc('month',today::timestamp) then raise exception 'Submit regularization by the last day of the attendance month (IST)';end if;
 if not exists(select 1 from public.trainer_assignments a where a.trainer_id=actor and a.school_id=target_school and a.started_on<=day_date and (a.ended_on is null or a.ended_on>=day_date))
  and not exists(select 1 from public.trainer_attendance a where a.trainer_id=actor and a.school_id=target_school and a.attendance_date=day_date) then raise exception 'No school assignment on that date';end if;
 if request_category is null or request_category not in ('late_arrival','early_departure','missed_in','missed_out','missed_both','multiple_exceptions','gps_technical','official_duty')
  or coalesce(char_length(trim(reason_text)),0) not between 3 and 1500 or proposed_in is null or proposed_out is null or proposed_out<=proposed_in then raise exception 'Enter a reason and valid requested clock-in and clock-out times';end if;
 start_at:=(day_date+proposed_in) at time zone 'Asia/Kolkata';end_at:=(day_date+proposed_out) at time zone 'Asia/Kolkata';
 if end_at>captured then raise exception 'Requested punch times cannot be in the future';end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||target_school::text||day_date::text,0));
 select * into prior from public.attendance_regularizations where id=request_id;
 if found then
  if prior.trainer_id=actor and prior.school_id=target_school and prior.attendance_date=day_date and prior.category=request_category and prior.reason=trim(reason_text) and prior.requested_in=start_at and prior.requested_out=end_at and prior.proof_path is not distinct from attachment then return prior.id;end if;
  raise exception 'Request identifier already used';
 end if;
 select * into raw from public.trainer_attendance where trainer_id=actor and school_id=target_school and attendance_date=day_date;
 if day_date=today and raw.check_out_time is null and (captured at time zone 'Asia/Kolkata')::time<time '16:30' then raise exception 'Submit after clock-out or after 4:30 PM when the working day ends';end if;
 if exists(select 1 from public.attendance_regularizations r where r.trainer_id=actor and r.school_id=target_school and r.attendance_date=day_date and r.status in ('pending','approved')) then raise exception 'A pending or approved request already exists for this day';end if;
 if attachment is not null and (attachment !~ ('^'||actor::text||'/'||request_id::text||'/proof\.(pdf|jpg|png|webp)$') or not exists(select 1 from storage.objects o where o.bucket_id='attendance-proof' and o.name=attachment)) then raise exception 'Attachment could not be verified';end if;
 insert into public.attendance_regularizations(id,trainer_id,school_id,attendance_date,category,reason,requested_in,requested_out,original_in,original_out,proof_path)
 values(request_id,actor,target_school,day_date,request_category,trim(reason_text),start_at,end_at,raw.check_in_time,raw.check_out_time,attachment);
 return request_id;
end $$;

create function cyient_private.review_attendance_regularization(request_id uuid,approve boolean,review_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=cyient_private.current_staff_id(); today date:=(clock_timestamp() at time zone 'Asia/Kolkata')::date; r public.attendance_regularizations%rowtype; raw public.trainer_attendance%rowtype;
begin
 if auth.uid() is null or actor is null or cyient_private.current_staff_role() is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if approve is null or coalesce(char_length(review_note),0)>1500 or (not approve and coalesce(char_length(trim(review_note)),0)<3) then raise exception 'Provide a rejection reason';end if;
 select * into r from public.attendance_regularizations where id=request_id for update;
 if not found or r.status<>'pending' then raise exception 'Request is no longer pending';end if;
 if date_trunc('month',r.attendance_date::timestamp)<>date_trunc('month',today::timestamp) then raise exception 'The month is closed; the approval deadline has passed';end if;
 select * into raw from public.trainer_attendance where trainer_id=r.trainer_id and school_id=r.school_id and attendance_date=r.attendance_date;
 if approve and (raw.check_in_time is distinct from r.original_in or raw.check_out_time is distinct from r.original_out) then raise exception 'Actual punches changed since submission. Reject with a reason and ask the trainer to resubmit';end if;
 update public.attendance_regularizations set status=case when approve then 'approved' else 'rejected' end,reviewed_by=actor,reviewed_at=clock_timestamp(),decision_note=nullif(trim(review_note),'') where id=request_id;
 return request_id;
end $$;

create function cyient_private.set_attendance_calendar(target_school uuid,effective_date date,weekdays smallint[],working boolean,day_label text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=cyient_private.current_staff_id(); today date:=(clock_timestamp() at time zone 'Asia/Kolkata')::date;
begin
 if auth.uid() is null or actor is null or cyient_private.current_staff_role() is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if target_school is null or effective_date is null or not exists(select 1 from public.schools where id=target_school and deleted_at is null) then raise exception 'Select a valid school and date';end if;
 if weekdays is not null then
  if effective_date<today or cardinality(weekdays) not between 1 and 7 or array_position(weekdays,null) is not null or not weekdays <@ array[1,2,3,4,5,6,7]::smallint[] then raise exception 'Choose working days and an effective date today or later';end if;
  insert into public.attendance_weekly_calendars(school_id,effective_on,working_days,changed_by)
   values(target_school,effective_date,array(select distinct x from unnest(weekdays) x order by x),actor)
   on conflict(school_id,effective_on) do update set working_days=excluded.working_days,changed_by=actor,changed_at=clock_timestamp();
 else
  if effective_date<date_trunc('month',today::timestamp)::date or working is null or coalesce(char_length(trim(day_label)),0) not between 1 and 120 then raise exception 'Choose an open-month or future date, its working status and a label';end if;
  insert into public.attendance_calendar_dates(school_id,attendance_date,is_working,label,changed_by)
   values(target_school,effective_date,working,trim(day_label),actor)
   on conflict(school_id,attendance_date) do update set is_working=excluded.is_working,label=excluded.label,changed_by=actor,changed_at=clock_timestamp();
 end if;
end $$;

-- The month report is derived from assignment dates and school calendars, not
-- just punches. Historical days without a known shift are not invented as absences.
create function cyient_private.attendance_month(month_start date,school_filter uuid,trainer_filter uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=cyient_private.current_staff_id(); role_name text:=cyient_private.current_staff_role(); now_at timestamptz:=statement_timestamp(); today date:=(now_at at time zone 'Asia/Kolkata')::date; month_end date; policy_start date; result jsonb;
begin
 if auth.uid() is null or actor is null or role_name not in ('trainer','admin') then raise exception 'Attendance access required';end if;
 if month_start is null or month_start<>date_trunc('month',month_start::timestamp)::date or month_start<date '2000-01-01' or month_start>date_trunc('month',today::timestamp)::date then raise exception 'Select a valid month';end if;
 if role_name='trainer' then trainer_filter:=actor;end if;
 month_end:=(month_start+interval '1 month - 1 day')::date;
 select effective_on into policy_start from cyient_private.attendance_policy where singleton;
 with days as (select g::date d from generate_series(month_start::timestamp,month_end::timestamp,interval '1 day') g),
 assignment_days as (
  select distinct on (a.trainer_id,d.d) a.trainer_id,a.school_id,d.d as attendance_date
  from days d join public.trainer_assignments a on a.started_on<=d.d and (a.ended_on is null or a.ended_on>=d.d) and a.start_source<>'legacy_activity'
  join public.schools s on s.id=a.school_id
  where d.d>=policy_start and (trainer_filter is null or a.trainer_id=trainer_filter)
   and (s.deleted_at is null or d.d<=(s.deleted_at at time zone 'Asia/Kolkata')::date)
   and (d.d<today or s.is_active)
   and (role_name='trainer' or d.d<=today)
  order by a.trainer_id,d.d,a.started_on desc,a.created_at desc,a.id
 ), keys as (
  select * from assignment_days
  union select a.trainer_id,a.school_id,a.attendance_date from public.trainer_attendance a where a.attendance_date between month_start and month_end and (trainer_filter is null or a.trainer_id=trainer_filter)
  union select r.trainer_id,r.school_id,r.attendance_date from public.attendance_regularizations r where r.attendance_date between month_start and month_end and (trainer_filter is null or r.trainer_id=trainer_filter)
 ), rows as (
 select k.trainer_id,k.school_id,k.attendance_date,p.full_name trainer_name,s.name school_name,
  raw.id punch_id,raw.check_in_time,raw.check_out_time,raw.check_in_distance_meters,raw.check_out_distance_meters,raw.gps_accuracy_meters,raw.check_out_accuracy_meters,
  coalesce(ex.is_working,extract(isodow from k.attendance_date)::smallint=any(coalesce(w.working_days,array[1,2,3,4,5,6]::smallint[]))) is_working,
  ex.label calendar_label,
  exists(select 1 from public.leave_requests l where l.trainer_id=k.trainer_id and l.school_id=k.school_id and l.status='approved' and l.deleted_at is null and k.attendance_date between l.start_date and l.end_date) on_leave,
  coalesce(raw.check_in_time is not null and (raw.check_in_time at time zone 'Asia/Kolkata')::time>time '09:30',false) late_arrival,
  coalesce(raw.check_out_time is not null and (raw.check_out_time at time zone 'Asia/Kolkata')::time<time '16:30',false) early_departure,
  r.id request_id,r.status request_status,r.category request_category,r.requested_in,r.requested_out,
  case when r.status='approved' then r.requested_in else raw.check_in_time end effective_in,
  case when r.status='approved' then r.requested_out else raw.check_out_time end effective_out
 from keys k join public.staff_profiles p on p.id=k.trainer_id join public.schools s on s.id=k.school_id
 left join public.trainer_attendance raw on raw.trainer_id=k.trainer_id and raw.school_id=k.school_id and raw.attendance_date=k.attendance_date
 left join public.attendance_calendar_dates ex on ex.school_id=k.school_id and ex.attendance_date=k.attendance_date
 left join lateral(select working_days from public.attendance_weekly_calendars w where w.school_id=k.school_id and w.effective_on<=k.attendance_date order by w.effective_on desc limit 1) w on true
 left join lateral(select * from public.attendance_regularizations r where r.trainer_id=k.trainer_id and r.school_id=k.school_id and r.attendance_date=k.attendance_date order by (r.status in ('pending','approved')) desc,r.submitted_at desc limit 1) r on true
 where (school_filter is null or k.school_id=school_filter) and (trainer_filter is null or k.trainer_id=trainer_filter)
 ), classified as (
 select rows.*,
 case
 when attendance_date>today then case when not is_working then 'holiday' when on_leave then 'leave' else 'upcoming' end
 when check_in_time is null and check_out_time is null and on_leave then 'leave'
 when check_in_time is null and check_out_time is null and not is_working then 'holiday'
 when check_in_time is null and check_out_time is null and attendance_date=today and (now_at at time zone 'Asia/Kolkata')::time<time '16:30' then 'awaiting'
 when check_in_time is null and check_out_time is null then 'absent'
 when check_in_time is null then 'missed_in'
 when check_out_time is null and (attendance_date<today or (now_at at time zone 'Asia/Kolkata')::time>=time '16:30') then 'missed_out'
 when check_out_time is null then case when late_arrival then 'late' else 'in_progress' end
 when late_arrival and early_departure then 'late_early'
 when late_arrival then 'late'
 when early_departure then 'early'
 else 'present' end raw_status
 from rows
 )
 select coalesce(jsonb_agg(to_jsonb(c)||jsonb_build_object('status',case when c.request_status='approved' then 'regularized' else c.raw_status end,
 'duration_minutes',case when c.effective_in is not null and c.effective_out>=c.effective_in then floor(extract(epoch from (c.effective_out-c.effective_in))/60)::integer else null end,
 'can_request',c.attendance_date<=today and date_trunc('month',c.attendance_date::timestamp)=date_trunc('month',today::timestamp)
  and coalesce(c.request_status,'') not in ('pending','approved') and (c.check_out_time is not null or c.attendance_date<today or (now_at at time zone 'Asia/Kolkata')::time>=time '16:30')
  and c.raw_status not in ('present','holiday','leave','upcoming','in_progress','awaiting')
 ) order by c.attendance_date,c.school_name,c.trainer_name),'[]'::jsonb) into result from classified c;
 return jsonb_build_object('today',today,'server_now',now_at,'month_start',month_start,'month_end',month_end,'policy_start',policy_start,'rows',result,
 'requests',coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('trainer_name',p.full_name,'school_name',s.name,'reviewer_name',v.full_name) order by r.submitted_at desc)
 from public.attendance_regularizations r join public.staff_profiles p on p.id=r.trainer_id join public.schools s on s.id=r.school_id left join public.staff_profiles v on v.id=r.reviewed_by
 where r.attendance_date between month_start and month_end and (school_filter is null or r.school_id=school_filter) and (trainer_filter is null or r.trainer_id=trainer_filter)),'[]'::jsonb));
end $$;

-- Thin exposed invoker wrappers; the privileged functions live in a private schema.
create function public.submit_attendance_regularization(request_id uuid,target_school uuid,day_date date,request_category text,reason_text text,proposed_in time,proposed_out time,attachment text)
returns uuid language sql security invoker set search_path='' as $$ select cyient_private.submit_attendance_regularization(request_id,target_school,day_date,request_category,reason_text,proposed_in,proposed_out,attachment) $$;
create function public.review_attendance_regularization(request_id uuid,approve boolean,review_note text)
returns uuid language sql security invoker set search_path='' as $$ select cyient_private.review_attendance_regularization(request_id,approve,review_note) $$;
create function public.set_attendance_calendar(target_school uuid,effective_date date,weekdays smallint[],working boolean,day_label text)
returns void language sql security invoker set search_path='' as $$ select cyient_private.set_attendance_calendar(target_school,effective_date,weekdays,working,day_label) $$;
create function public.attendance_month(month_start date,school_filter uuid default null,trainer_filter uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$ select cyient_private.attendance_month(month_start,school_filter,trainer_filter) $$;
revoke all on function cyient_private.submit_attendance_regularization(uuid,uuid,date,text,text,time,time,text),cyient_private.review_attendance_regularization(uuid,boolean,text),cyient_private.set_attendance_calendar(uuid,date,smallint[],boolean,text),cyient_private.attendance_month(date,uuid,uuid),
 public.submit_attendance_regularization(uuid,uuid,date,text,text,time,time,text),public.review_attendance_regularization(uuid,boolean,text),public.set_attendance_calendar(uuid,date,smallint[],boolean,text),public.attendance_month(date,uuid,uuid) from public,anon,authenticated;
grant execute on function cyient_private.submit_attendance_regularization(uuid,uuid,date,text,text,time,time,text),cyient_private.review_attendance_regularization(uuid,boolean,text),cyient_private.set_attendance_calendar(uuid,date,smallint[],boolean,text),cyient_private.attendance_month(date,uuid,uuid),
 public.submit_attendance_regularization(uuid,uuid,date,text,text,time,time,text),public.review_attendance_regularization(uuid,boolean,text),public.set_attendance_calendar(uuid,date,smallint[],boolean,text),public.attendance_month(date,uuid,uuid) to authenticated;
create trigger trg_audit_attendance_regularizations after insert or update or delete on public.attendance_regularizations
for each row execute function cyient_private.audit_trigger_func();
