-- Separate completed robotics sessions from legacy daily attendance.
-- No legacy attendance, student, or trainer records are rewritten.
create table public.robotics_sessions (
  id uuid primary key,
  school_id uuid not null references public.schools(id) on delete restrict,
  class_id uuid not null references public.classes(id) on delete restrict,
  trainer_id uuid not null references public.staff_profiles(id) on delete restrict,
  class_name text not null,
  trainer_name text not null,
  session_date date not null,
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  topic text not null check (char_length(trim(topic)) between 1 and 250),
  remarks text not null default '' check (char_length(remarks) <= 2000),
  present_count integer not null check (present_count >= 0),
  late_count integer not null check (late_count >= 0),
  absent_count integer not null check (absent_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (present_count + late_count + absent_count > 0)
);
create table public.robotics_session_attendance (
  session_id uuid not null references public.robotics_sessions(id) on delete restrict,
  student_id uuid not null references public.students(id) on delete restrict,
  student_name text not null,
  roll_number text,
  status text not null check (status in ('present','late','absent')),
  primary key (session_id,student_id)
);
create index robotics_sessions_school_date_idx on public.robotics_sessions(school_id,session_date desc,id);
create index robotics_sessions_class_idx on public.robotics_sessions(class_id);
create index robotics_sessions_trainer_idx on public.robotics_sessions(trainer_id);
create index robotics_session_attendance_student_idx on public.robotics_session_attendance(student_id);
alter table public.robotics_sessions enable row level security;
alter table public.robotics_session_attendance enable row level security;
revoke all on public.robotics_sessions,public.robotics_session_attendance from public,anon,authenticated;
grant select on public.robotics_sessions,public.robotics_session_attendance to authenticated;
create policy robotics_sessions_read on public.robotics_sessions for select to authenticated
  using (cyient_private.can_manage_roster(school_id));
create policy robotics_session_attendance_read on public.robotics_session_attendance for select to authenticated
  using (exists(select 1 from public.robotics_sessions s where s.id=robotics_session_attendance.session_id));
-- Writes are only through a transactional RPC, so a session cannot be saved without its roster.
create function cyient_private.save_robotics_session(
  session_key uuid, target_school uuid, target_class uuid, held_on date, minutes integer,
  topic_text text, remarks_text text, attendance_marks jsonb, editing boolean default false, expected_updated_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid:=cyient_private.current_staff_id();
  prior public.robotics_sessions%rowtype;
  teacher text; classroom text; roster_count integer; submitted_count integer;
  p integer; l integer; a integer;
begin
  if auth.uid() is null or actor is null or cyient_private.current_staff_role() is distinct from 'trainer'
    or cyient_private.current_staff_school() is distinct from target_school then
    raise exception 'Only your assigned trainer can record a session.' using errcode='42501';
  end if;
  if session_key is null or target_school is null or target_class is null or held_on is null
    or held_on < date '2000-01-01' or held_on > (now() at time zone 'Asia/Kolkata')::date
    or minutes is null or minutes not between 1 and 1440 or topic_text is null
    or char_length(trim(topic_text)) not between 1 and 250 or coalesce(char_length(remarks_text),0)>2000
    or jsonb_typeof(attendance_marks) is distinct from 'array' or editing is null then
    raise exception 'Enter a valid date, duration, topic and attendance.' using errcode='22023';
  end if;
  -- Serialize retries for a client-generated session UUID (not school/class/date).
  perform pg_advisory_xact_lock(hashtextextended(session_key::text,0));
  select * into prior from public.robotics_sessions where id=session_key for update;
  if found then
    if prior.trainer_id<>actor or prior.school_id<>target_school or prior.class_id<>target_class then
      raise exception 'Session does not belong to your assignment.' using errcode='42501';
    end if;
    if not editing then return jsonb_build_object('id',session_key,'already_saved',true); end if;
    if expected_updated_at is distinct from prior.updated_at then
      raise exception 'Session has changed. Reopen it before editing.' using errcode='22023';
    end if;
  elsif editing then
    raise exception 'Session not found.' using errcode='22023';
  end if;
  if not exists(select 1 from public.schools where id=target_school and is_active and deleted_at is null) then
    raise exception 'School is inactive.' using errcode='22023';
  end if;
  select full_name into teacher from public.staff_profiles where id=actor and is_active and deleted_at is null and school_id=target_school;
  if teacher is null then raise exception 'Trainer assignment changed.' using errcode='42501'; end if;
  select name into classroom from public.classes where id=target_class and school_id=target_school and is_active and deleted_at is null;
  if classroom is null then raise exception 'Select an active class at your school.' using errcode='22023'; end if;
  -- Snapshot the active roster, or use the saved roster on correction. This avoids
  -- treating later joiners or transferred students as if they attended old sessions.
  select count(*) into roster_count from (
    select student_id from public.robotics_session_attendance where editing and session_id=session_key
    union all
    select id from public.students where not editing and school_id=target_school and class_id=target_class and is_active and deleted_at is null
  ) r;
  select count(*),count(*) filter(where m.status='present'),count(*) filter(where m.status='late'),count(*) filter(where m.status='absent')
    into submitted_count,p,l,a from jsonb_to_recordset(attendance_marks) m(student_id uuid,status text);
  if roster_count=0 or submitted_count<>roster_count or submitted_count<>p+l+a or
    (select count(distinct m.student_id) from jsonb_to_recordset(attendance_marks) m(student_id uuid,status text))<>roster_count or
    exists(select 1 from jsonb_to_recordset(attendance_marks) m(student_id uuid,status text)
      where (editing and not exists(select 1 from public.robotics_session_attendance r where r.session_id=session_key and r.student_id=m.student_id))
      or (not editing and not exists(select 1 from public.students r where r.id=m.student_id and r.school_id=target_school and r.class_id=target_class and r.is_active and r.deleted_at is null))) then
    raise exception 'Mark every student in the current session roster. Reload if the roster changed.' using errcode='22023';
  end if;
  if editing then
    update public.robotics_sessions set session_date=held_on,duration_minutes=minutes,topic=trim(topic_text),
      remarks=coalesce(trim(remarks_text),''),present_count=p,late_count=l,absent_count=a,updated_at=clock_timestamp()
      where id=session_key;
    update public.robotics_session_attendance r set status=m.status from jsonb_to_recordset(attendance_marks) m(student_id uuid,status text)
      where r.session_id=session_key and r.student_id=m.student_id;
  else
    insert into public.robotics_sessions(id,school_id,class_id,trainer_id,class_name,trainer_name,session_date,duration_minutes,topic,remarks,present_count,late_count,absent_count)
      values(session_key,target_school,target_class,actor,classroom,teacher,held_on,minutes,trim(topic_text),coalesce(trim(remarks_text),''),p,l,a);
    insert into public.robotics_session_attendance(session_id,student_id,student_name,roll_number,status)
      select session_key,s.id,s.full_name,s.roll_number,m.status
      from jsonb_to_recordset(attendance_marks) m(student_id uuid,status text)
      join public.students s on s.id=m.student_id and s.school_id=target_school and s.class_id=target_class and s.is_active and s.deleted_at is null;
    if (select count(*) from public.robotics_session_attendance where session_id=session_key)<>roster_count then
      raise exception 'Class roster changed. Reload and try again.' using errcode='22023';
    end if;
  end if;
  return jsonb_build_object('id',session_key,'already_saved',false);
end;
$$;
revoke all on function cyient_private.save_robotics_session(uuid,uuid,uuid,date,integer,text,text,jsonb,boolean,timestamptz) from public,anon,authenticated;
grant execute on function cyient_private.save_robotics_session(uuid,uuid,uuid,date,integer,text,text,jsonb,boolean,timestamptz) to authenticated;
create function public.save_robotics_session(
  session_key uuid, target_school uuid, target_class uuid, held_on date, minutes integer,
  topic_text text, remarks_text text, attendance_marks jsonb, editing boolean default false, expected_updated_at timestamptz default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select cyient_private.save_robotics_session(session_key,target_school,target_class,held_on,minutes,topic_text,remarks_text,attendance_marks,editing,expected_updated_at)
$$;
revoke all on function public.save_robotics_session(uuid,uuid,uuid,date,integer,text,text,jsonb,boolean,timestamptz) from public,anon,authenticated;
grant execute on function public.save_robotics_session(uuid,uuid,uuid,date,integer,text,text,jsonb,boolean,timestamptz) to authenticated;

-- All report figures are aggregated on recorded sessions, never on a planned timetable.
-- Existing daily attendance remains separate and does not acquire imaginary durations.
create function public.robotics_session_analytics(target_school uuid, from_date date, to_date date)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare report jsonb;
begin
  if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' then
    raise exception 'Administrator access required.' using errcode='42501';
  end if;
  if target_school is null or from_date is null or to_date is null or from_date>to_date or to_date-from_date>366 then
    raise exception 'Select a valid date range of up to one year.' using errcode='22023';
  end if;
  if not exists(select 1 from public.schools where id=target_school) then
    raise exception 'School not found.' using errcode='22023';
  end if;
  with sessions as materialized (
    select * from public.robotics_sessions where school_id=target_school and session_date between from_date and to_date
  ), marks as materialized (
    select s.class_id,s.trainer_id,s.session_date,s.duration_minutes,a.student_id,a.student_name,a.roll_number,a.status
    from sessions s join public.robotics_session_attendance a on a.session_id=s.id
  ), roster as (
    select id as student_id,class_id,full_name,roll_number,is_active
    from public.students where school_id=target_school and deleted_at is null
  ), per_student as (
    select class_id,student_id,
      (array_agg(student_name order by session_date desc))[1] as name,
      (array_agg(roll_number order by session_date desc))[1] as roll_number,
      count(*) filter(where status='present') as present,
      count(*) filter(where status='late') as late,
      count(*) filter(where status='absent') as absent,
      coalesce(sum(duration_minutes) filter(where status in ('present','late')),0) as attended_minutes,
      coalesce(sum(duration_minutes),0) as offered_minutes,
      max(session_date) filter(where status in ('present','late')) as last_attended
      from marks group by class_id,student_id
  ), student_keys as (
    select class_id,student_id from roster union select class_id,student_id from per_student
  ), student_rows as (
    select k.class_id,k.student_id,coalesce(r.full_name,p.name,'Unknown student') as name,
      coalesce(r.roll_number,p.roll_number) as roll_number,
      r.student_id is not null as current_roster,coalesce(r.is_active,false) as active,
      coalesce(p.present,0) as present,coalesce(p.late,0) as late,coalesce(p.absent,0) as absent,
      coalesce(p.attended_minutes,0) as attended_minutes,coalesce(p.offered_minutes,0) as offered_minutes,p.last_attended
    from student_keys k
      left join roster r on r.student_id=k.student_id and r.class_id is not distinct from k.class_id
      left join per_student p on p.student_id=k.student_id and p.class_id is not distinct from k.class_id
  ), class_rows as (
    select c.id,c.name,c.grade,c.section,c.is_active and c.deleted_at is null as active
    from public.classes c where c.school_id=target_school or exists(select 1 from sessions s where s.class_id=c.id)
    union all select null,'Unassigned',null,null,false where exists(select 1 from student_keys where class_id is null)
  ), trainer_sessions as (
    select trainer_id,class_id,grouping(class_id)=1 as whole_school,
      (array_agg(trainer_name order by session_date desc,created_at desc))[1] as name,
      count(*) as sessions,sum(duration_minutes) as teaching_minutes,count(distinct class_id) as classes_covered
    from sessions group by grouping sets ((trainer_id),(trainer_id,class_id))
  ), trainer_reach as (
    select trainer_id,class_id,grouping(class_id)=1 as whole_school,
      count(distinct student_id) filter(where status in ('present','late')) as students_reached
    from marks group by grouping sets ((trainer_id),(trainer_id,class_id))
  ), trainer_rows as (
    select t.*,coalesce(r.students_reached,0) as students_reached from trainer_sessions t
    left join trainer_reach r on r.trainer_id=t.trainer_id and r.whole_school=t.whole_school and r.class_id is not distinct from t.class_id
  )
  select jsonb_build_object(
    'school',(select jsonb_build_object('id',id,'name',name,'code',code,'active',is_active and deleted_at is null) from public.schools where id=target_school),
    'classes',coalesce((select jsonb_agg(to_jsonb(c) order by c.name,c.id) from class_rows c),'[]'::jsonb),
    'students',coalesce((select jsonb_agg(to_jsonb(s) order by s.name,s.student_id,s.class_id) from student_rows s),'[]'::jsonb),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) order by s.session_date desc,s.created_at desc,s.id) from sessions s),'[]'::jsonb),
    'trainers',coalesce((select jsonb_agg(to_jsonb(t) order by t.name,t.class_id) from trainer_rows t),'[]'::jsonb)
  ) into report;
  return report;
end;
$$;
revoke all on function public.robotics_session_analytics(uuid,date,date) from public,anon,authenticated;
grant execute on function public.robotics_session_analytics(uuid,date,date) to authenticated;
