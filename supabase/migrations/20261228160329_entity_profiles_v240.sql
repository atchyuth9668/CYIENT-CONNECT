-- No historical records are overwritten. Joining date is an explicit HR field.
alter table cyient_private.staff_personal_details add column joining_date date;
create or replace function cyient_private.my_personal_details() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not cyient_private.staff_session_ready() then raise exception 'Access denied' using errcode='42501'; end if;
 select jsonb_build_object('date_of_birth',d.date_of_birth,'address',d.address,'joining_date',d.joining_date)
 into result from public.staff_profiles p left join cyient_private.staff_personal_details d on d.staff_id=p.id
 where p.user_id=auth.uid() and p.is_active and p.deleted_at is null;
 if result is null then raise exception 'Access denied' using errcode='42501'; end if;
 return result;
end $$;

create function cyient_private.set_trainer_joining_date(target_id uuid,joined_on date) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' then raise exception 'Administrator access required' using errcode='42501'; end if;
 if joined_on<date '1900-01-01' or joined_on>(now() at time zone 'Asia/Kolkata')::date then raise exception 'Invalid joining date' using errcode='22023'; end if;
 if not exists(select 1 from public.staff_profiles where id=target_id and role='trainer') then raise exception 'Trainer not found' using errcode='22023'; end if;
 insert into cyient_private.staff_personal_details(staff_id,joining_date) values(target_id,joined_on)
 on conflict(staff_id) do update set joining_date=excluded.joining_date;
end $$;
create function public.set_trainer_joining_date(target_id uuid,joined_on date) returns void
language sql security invoker set search_path='' as $$ select cyient_private.set_trainer_joining_date(target_id,joined_on) $$;

-- Private profile pictures. Stable object name, fixed MIME allowlist, 5 MB limit.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('staff-profile-photos','staff-profile-photos',false,5242880,array['image/jpeg','image/png','image/webp']);
create function cyient_private.staff_photo_access(object_name text,write_access boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(auth.uid() is not null and cyient_private.staff_session_ready() and exists(
 select 1 from public.staff_profiles p where p.id::text||'/avatar'=object_name
 and ((p.user_id=auth.uid() and p.is_active and p.deleted_at is null)
 or (not write_access and p.role='trainer' and cyient_private.current_staff_role()='admin'))),false)
$$;
create policy staff_photo_read on storage.objects for select to authenticated
 using(bucket_id='staff-profile-photos' and cyient_private.staff_photo_access(name,false));
create policy staff_photo_insert on storage.objects for insert to authenticated
 with check(bucket_id='staff-profile-photos' and cyient_private.staff_photo_access(name,true));
create policy staff_photo_update on storage.objects for update to authenticated
 using(bucket_id='staff-profile-photos' and cyient_private.staff_photo_access(name,true))
 with check(bucket_id='staff-profile-photos' and cyient_private.staff_photo_access(name,true));
create policy staff_photo_delete on storage.objects for delete to authenticated
 using(bucket_id='staff-profile-photos' and cyient_private.staff_photo_access(name,true));

-- Explicit scope checks before bypassing RLS for exact aggregate counts and past
-- assignments. Trainers see only students and sessions from their current school.
create function cyient_private.entity_profile(entity_kind text,target_id uuid,session_page integer default 0) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor_role text:=cyient_private.current_staff_role(); actor_id uuid:=cyient_private.current_staff_id();
 scope_school uuid; entity jsonb; metrics jsonb:='{}'::jsonb; assignment_rows jsonb:='[]'::jsonb;
 class_rows jsonb:='[]'::jsonb; assessment_rows jsonb:='[]'::jsonb; history_rows jsonb:='[]'::jsonb; session_rows jsonb; learning jsonb;
begin
 if auth.uid() is null or actor_id is null or actor_role is null or target_id is null
 or session_page is null or session_page<0 or session_page>100000
 or entity_kind is null or entity_kind not in ('trainer','school','student') then
 raise exception 'Access denied or invalid selection' using errcode='42501'; end if;
 if actor_role<>'admin' and not (actor_role='trainer' and entity_kind='student') then
 raise exception 'Access denied' using errcode='42501'; end if;
 if actor_role='trainer' then
  select p.school_id into scope_school from public.staff_profiles p join public.schools s on s.id=p.school_id
  where p.id=actor_id and p.is_active and p.deleted_at is null and s.is_active and s.deleted_at is null;
  if scope_school is null then raise exception 'Access denied' using errcode='42501'; end if;
 end if;
 if entity_kind='trainer' then
  select jsonb_build_object('id',p.id,'name',p.full_name,'email',p.email,'phone',p.phone,'date_of_birth',d.date_of_birth,
   'address',d.address,'joining_date',d.joining_date,'created_at',p.created_at,'active',p.is_active and p.deleted_at is null,
   'archived',p.deleted_at is not null,'school_name',s.name,'school_id',p.school_id,'has_login',p.user_id is not null,
   'first_assignment',(select min(a.started_on) from public.trainer_assignments a where a.trainer_id=p.id and a.start_source<>'legacy_activity'))
  into entity from public.staff_profiles p left join cyient_private.staff_personal_details d on d.staff_id=p.id
  left join public.schools s on s.id=p.school_id where p.id=target_id and p.role='trainer';
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',s.name,'related_id',s.id,'started_on',a.started_on,'ended_on',a.ended_on,
   'start_source',a.start_source,'end_reason',a.end_reason,'current',a.ended_on is null and p.school_id=a.school_id and p.is_active and p.deleted_at is null and s.is_active and s.deleted_at is null) order by a.started_on desc,a.id),'[]')
  into assignment_rows from public.trainer_assignments a join public.schools s on s.id=a.school_id join public.staff_profiles p on p.id=a.trainer_id where a.trainer_id=target_id;
  select jsonb_build_object('schools_worked',(select count(distinct a.school_id) from public.trainer_assignments a where a.trainer_id=target_id),
   'attendance_records',(select count(*) from public.trainer_attendance where trainer_id=target_id),
   'approved_leave',(select count(*) from public.leave_requests where trainer_id=target_id and status='approved' and deleted_at is null),
   'issues',(select count(*) from public.issue_reports where trainer_id=target_id and deleted_at is null),
   'regularizations',(select count(*) from public.attendance_regularizations where trainer_id=target_id and status='approved')) into metrics;
 elsif entity_kind='school' then
  select jsonb_build_object('id',s.id,'name',s.name,'code',s.code,'city',s.city,'address',s.address,'maps_url',s.maps_url,
   'active',s.is_active and s.deleted_at is null,'archived',s.deleted_at is not null,'created_at',s.created_at) into entity
  from public.schools s where s.id=target_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',p.full_name,'related_id',p.id,'started_on',a.started_on,'ended_on',a.ended_on,
   'start_source',a.start_source,'end_reason',a.end_reason,'current',a.ended_on is null and p.school_id=a.school_id and p.is_active and p.deleted_at is null and s.is_active and s.deleted_at is null) order by a.started_on desc,a.id),'[]')
  into assignment_rows from public.trainer_assignments a join public.staff_profiles p on p.id=a.trainer_id join public.schools s on s.id=a.school_id where a.school_id=target_id;
  select jsonb_build_object('active_students',(select count(*) from public.students where school_id=target_id and is_active and deleted_at is null),
   'total_students',(select count(*) from public.students where school_id=target_id),
   'active_classes',(select count(*) from public.classes where school_id=target_id and is_active and deleted_at is null),
   'current_trainers',(select count(*) from public.staff_profiles where school_id=target_id and role='trainer' and is_active and deleted_at is null),
   'former_trainers',(select count(distinct a.trainer_id) from public.trainer_assignments a where a.school_id=target_id
      and not exists(select 1 from public.staff_profiles p where p.id=a.trainer_id and p.school_id=target_id and p.is_active and p.deleted_at is null)),
   'attendance_records',(select count(*) from public.trainer_attendance where school_id=target_id),
   'issues',(select count(*) from public.issue_reports where school_id=target_id and deleted_at is null),
   'open_issues',(select count(*) from public.issue_reports where school_id=target_id and deleted_at is null and status not in ('approved','resolved'))) into metrics;
  select coalesce(jsonb_agg(to_jsonb(c) order by c.name,c.id),'[]') into class_rows from (
   select c.id,c.name,c.is_active and c.deleted_at is null as active,(select count(*) from public.students st where st.class_id=c.id and st.school_id=target_id and st.is_active and st.deleted_at is null) as students
   from public.classes c where c.school_id=target_id order by c.name,c.id) c;
 else
  select jsonb_build_object('id',p.id,'name',p.full_name,'roll_number',p.roll_number,'class_name',c.name,'school_name',s.name,'school_id',s.id,
   'active',p.is_active and p.deleted_at is null,'archived',p.deleted_at is not null,'created_at',p.created_at)
  into entity from public.students p join public.schools s on s.id=p.school_id left join public.classes c on c.id=p.class_id
  where p.id=target_id and (actor_role='admin' or (p.school_id=scope_school and p.deleted_at is null));
  select jsonb_build_object('daily_attendance_records',count(*),'daily_present',count(*) filter(where status in ('present','late')),'daily_absent',count(*) filter(where status='absent'))
   into metrics from public.student_attendance where student_id=target_id and (scope_school is null or school_id=scope_school);
  select metrics||jsonb_build_object('assessments',count(*),'average_score',round(avg(score),1)) into metrics
  from public.student_assessments where student_id=target_id and (scope_school is null or school_id=scope_school);
  select coalesce(jsonb_agg(to_jsonb(a) order by a.assessed_on desc,a.id),'[]') into assessment_rows from (
   select id,assessed_on,skill,score,remarks,class_name from public.student_assessments
   where student_id=target_id and (scope_school is null or school_id=scope_school)
   order by assessed_on desc,id limit 25) a;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.academic_year desc,h.id),'[]') into history_rows from (
   select id,academic_year,from_class_name,to_class_name,promoted_at from public.student_class_history
   where student_id=target_id and (scope_school is null or school_id=scope_school)) h;
 end if;
 if entity is null then raise exception 'Profile not available' using errcode='42501'; end if;
 -- Count unique pupils actually present or late, not roster size or repeated visits.
 with filtered as (
  select s.*,a.status as student_status from public.robotics_sessions s
  left join public.robotics_session_attendance a on entity_kind='student' and a.session_id=s.id and a.student_id=target_id
  where case entity_kind when 'trainer' then s.trainer_id=target_id when 'school' then s.school_id=target_id
  else a.student_id=target_id and (scope_school is null or s.school_id=scope_school) end
 ), totals as (
  select count(*) sessions,coalesce(sum(duration_minutes) filter(where entity_kind<>'student' or student_status in ('present','late')),0) minutes,
   coalesce(sum(case when entity_kind='student' then (student_status='present')::int else present_count end),0) present,
   coalesce(sum(case when entity_kind='student' then (student_status='late')::int else late_count end),0) late,
   coalesce(sum(case when entity_kind='student' then (student_status='absent')::int else absent_count end),0) absent,
   count(distinct class_id) classes
  from filtered
 )
 select to_jsonb(totals)||jsonb_build_object('distinct_students',case when entity_kind='student' then null else
   (select count(distinct a.student_id) from public.robotics_session_attendance a join filtered f on f.id=a.session_id where a.status in ('present','late')) end),
  coalesce((select jsonb_agg(to_jsonb(x) order by x.session_date desc,x.id desc) from
   (select id,session_date,school_id,(select name from public.schools where id=f.school_id) school_name,class_name,trainer_name,topic,duration_minutes,present_count,late_count,absent_count,student_status
    from filtered f order by session_date desc,id desc limit 25 offset session_page*25)x),'[]')
 into learning,session_rows from totals;
 return jsonb_build_object('entity',entity,'metrics',metrics||learning,'assignments',assignment_rows,'classes',class_rows,'assessments',assessment_rows,'class_history',history_rows,'sessions',session_rows,'page',session_page,'page_size',25);
end $$;
create function public.entity_profile(entity_kind text,target_id uuid,session_page integer default 0) returns jsonb
language sql stable security invoker set search_path='' as $$ select cyient_private.entity_profile(entity_kind,target_id,session_page) $$;
revoke all on function cyient_private.entity_profile(text,uuid,integer),public.entity_profile(text,uuid,integer),
 cyient_private.set_trainer_joining_date(uuid,date),public.set_trainer_joining_date(uuid,date),cyient_private.staff_photo_access(text,boolean) from public,anon,authenticated;
grant execute on function cyient_private.entity_profile(text,uuid,integer),public.entity_profile(text,uuid,integer),
 cyient_private.set_trainer_joining_date(uuid,date),public.set_trainer_joining_date(uuid,date),cyient_private.staff_photo_access(text,boolean) to authenticated;
