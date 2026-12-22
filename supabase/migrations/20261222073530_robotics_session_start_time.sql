-- Capture the server's time when the trainer starts a session, rather than
-- guessing it from the duration or the later attendance-save time.
alter table public.robotics_sessions add column started_at timestamptz;
alter table public.robotics_sessions add constraint robotics_session_start_date_check
  check (started_at is null or session_date=(started_at at time zone 'Asia/Kolkata')::date);
-- Older completed sessions intentionally keep NULL, since their start was not recorded.
create table cyient_private.robotics_session_starts (
  id uuid primary key,
  school_id uuid not null references public.schools(id) on delete cascade,
  trainer_id uuid not null references public.staff_profiles(id) on delete cascade,
  started_at timestamptz not null default clock_timestamp()
);
alter table cyient_private.robotics_session_starts enable row level security;
revoke all on cyient_private.robotics_session_starts from public,anon,authenticated;
create index robotics_session_starts_school_idx on cyient_private.robotics_session_starts(school_id);
create index robotics_session_starts_trainer_idx on cyient_private.robotics_session_starts(trainer_id);

create function cyient_private.begin_robotics_session(session_key uuid,target_school uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare actor uuid:=cyient_private.current_staff_id(); captured timestamptz;
begin
  if auth.uid() is null or actor is null or cyient_private.current_staff_role() is distinct from 'trainer'
    or cyient_private.current_staff_school() is distinct from target_school then
    raise exception 'Only your assigned trainer can start a session.' using errcode='42501';
  end if;
  if session_key is null or target_school is null or not exists(select 1 from public.schools where id=target_school and is_active and deleted_at is null) then
    raise exception 'Select an active school before starting.' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(session_key::text,0));
  if exists(select 1 from public.robotics_sessions where id=session_key) then
    raise exception 'This session was already saved. Start a new session.' using errcode='22023';
  end if;
  insert into cyient_private.robotics_session_starts(id,school_id,trainer_id) values(session_key,target_school,actor)
    on conflict(id) do nothing;
  select started_at into captured from cyient_private.robotics_session_starts where id=session_key and trainer_id=actor and school_id=target_school;
  if captured is null then raise exception 'Session start belongs to another assignment.' using errcode='42501';end if;
  return jsonb_build_object('id',session_key,'started_at',captured,'session_date',(captured at time zone 'Asia/Kolkata')::date);
end;
$$;
revoke all on function cyient_private.begin_robotics_session(uuid,uuid) from public,anon,authenticated;
grant execute on function cyient_private.begin_robotics_session(uuid,uuid) to authenticated;
create function public.begin_robotics_session(session_key uuid,target_school uuid)
returns jsonb language sql security invoker set search_path = '' as $$
 select cyient_private.begin_robotics_session(session_key,target_school)
$$;
revoke all on function public.begin_robotics_session(uuid,uuid) from public,anon,authenticated;
grant execute on function public.begin_robotics_session(uuid,uuid) to authenticated;

create function cyient_private.cancel_robotics_session_start(session_key uuid,target_school uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid:=cyient_private.current_staff_id();
begin
  if auth.uid() is null or actor is null or cyient_private.current_staff_role() is distinct from 'trainer'
    or cyient_private.current_staff_school() is distinct from target_school then
    raise exception 'Trainer access required.' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(session_key::text,0));
  delete from cyient_private.robotics_session_starts where id=session_key and school_id=target_school and trainer_id=actor;
end;
$$;
revoke all on function cyient_private.cancel_robotics_session_start(uuid,uuid) from public,anon,authenticated;
grant execute on function cyient_private.cancel_robotics_session_start(uuid,uuid) to authenticated;
create function public.cancel_robotics_session_start(session_key uuid,target_school uuid)
returns void language sql security invoker set search_path = '' as $$
 select cyient_private.cancel_robotics_session_start(session_key,target_school)
$$;
revoke all on function public.cancel_robotics_session_start(uuid,uuid) from public,anon,authenticated;
grant execute on function public.cancel_robotics_session_start(uuid,uuid) to authenticated;

create or replace function cyient_private.save_robotics_session(
  session_key uuid, target_school uuid, target_class uuid, held_on date, minutes integer,
  topic_text text, remarks_text text, attendance_marks jsonb, editing boolean default false, expected_updated_at timestamptz default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid:=cyient_private.current_staff_id();
  prior public.robotics_sessions%rowtype;
  teacher text; classroom text; roster_count integer; submitted_count integer; captured_start timestamptz;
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
  if editing then
    captured_start:=prior.started_at;
  else
    select started_at into captured_start from cyient_private.robotics_session_starts
      where id=session_key and trainer_id=actor and school_id=target_school;
    if not found then raise exception 'Start the session first to capture its start time.' using errcode='22023';end if;
  end if;
  if captured_start is not null and held_on is distinct from (captured_start at time zone 'Asia/Kolkata')::date then
    raise exception 'Session date must match the recorded start date.' using errcode='22023';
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
    insert into public.robotics_sessions(id,school_id,class_id,trainer_id,class_name,trainer_name,session_date,duration_minutes,topic,remarks,present_count,late_count,absent_count,started_at)
      values(session_key,target_school,target_class,actor,classroom,teacher,held_on,minutes,trim(topic_text),coalesce(trim(remarks_text),''),p,l,a,captured_start);
    insert into public.robotics_session_attendance(session_id,student_id,student_name,roll_number,status)
      select session_key,s.id,s.full_name,s.roll_number,m.status
      from jsonb_to_recordset(attendance_marks) m(student_id uuid,status text)
      join public.students s on s.id=m.student_id and s.school_id=target_school and s.class_id=target_class and s.is_active and s.deleted_at is null;
    if (select count(*) from public.robotics_session_attendance where session_id=session_key)<>roster_count then
      raise exception 'Class roster changed. Reload and try again.' using errcode='22023';
    end if;
  end if;
  if not editing then delete from cyient_private.robotics_session_starts where id=session_key and trainer_id=actor;end if;
  return jsonb_build_object('id',session_key,'already_saved',false);
end;
$$;
