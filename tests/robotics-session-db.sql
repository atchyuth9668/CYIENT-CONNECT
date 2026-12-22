-- Integration test: synthetic rows and identities are rolled back, no real accounts altered.
do $test$
declare
  t uuid:=gen_random_uuid(); tu uuid:=gen_random_uuid(); au uuid; ats text;
  school uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
  student1 uuid:=gen_random_uuid(); student2 uuid:=gen_random_uuid();
  session1 uuid:=gen_random_uuid(); session2 uuid:=gen_random_uuid();
  d date:=(now() at time zone 'Asia/Kolkata')::date; result jsonb;
  v timestamptz; first_start timestamptz; second_start timestamptz; canceled uuid:=gen_random_uuid(); worked boolean:=false; n int;
begin
  select p.user_id into au from public.staff_profiles p where role='admin' and is_active and deleted_at is null and user_id is not null limit 1;
  select id::text into ats from auth.sessions where user_id=au order by created_at desc limit 1;
  if au is null then raise exception 'No admin for verification';end if;
  if has_table_privilege('authenticated','public.robotics_sessions','INSERT') or has_table_privilege('anon','public.robotics_sessions','SELECT') then raise exception 'Unsafe table permission';end if;
  begin
    insert into auth.users(id,email,aud,role,raw_app_meta_data,raw_user_meta_data) values(tu,'transaction-test-'||tu||'@invalid.invalid','authenticated','authenticated','{}','{}');
    insert into public.schools(id,name,code,latitude,longitude) values(school,'Transactional session school','TEST-'||school,0,0);
    insert into public.staff_profiles(id,user_id,school_id,role,full_name) values(t,tu,school,'trainer','Synthetic trainer');
    insert into public.classes(id,school_id,name) values(c,school,'Transactional session test');
    insert into public.students(id,school_id,class_id,full_name) values(student1,school,c,'Synthetic 1');
    perform set_config('request.jwt.claims',jsonb_build_object('sub',tu,'role','authenticated')::text,true);
    perform set_config('request.jwt.claim.sub',tu::text,true);
    set local role authenticated;
    -- A save without a server-captured start is rejected.
    begin
      perform public.save_robotics_session(session1,school,c,d,45,'Missing start','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present')),false,null);
      raise exception 'Save without a start was incorrectly accepted';
    exception when invalid_parameter_value then null;end;
    result:=public.begin_robotics_session(session1,school);
    first_start:=(result->>'started_at')::timestamptz;
    d:=(result->>'session_date')::date;
    if first_start is null or d<>(first_start at time zone 'Asia/Kolkata')::date or first_start>clock_timestamp() then raise exception 'Invalid start timestamp';end if;
    result:=public.begin_robotics_session(session1,school);
    if (result->>'started_at')::timestamptz is distinct from first_start then raise exception 'Start retry changed the original time';end if;
    if exists(select 1 from public.robotics_sessions where id=session1) then raise exception 'Started but incomplete session counted as completed';end if;
    result:=public.save_robotics_session(session1,school,c,d,45,'Test session 1','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present')),false,null);
    if result->>'id'<>session1::text then raise exception 'Save returned incorrect ID';end if;
    if (select started_at from public.robotics_sessions where id=session1) is distinct from first_start then raise exception 'Saving changed the start time';end if;
    result:=public.save_robotics_session(session1,school,c,d,45,'Test session 1','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present')),false,null);
    if not (result->>'already_saved')::boolean then raise exception 'Retry failed to deduplicate';end if;
    reset role;
    insert into public.students(id,school_id,class_id,full_name) values(student2,school,c,'Synthetic 2');
    set local role authenticated;
    result:=public.begin_robotics_session(session2,school);
    second_start:=(result->>'started_at')::timestamptz;
    if second_start is null or second_start<first_start then raise exception 'Second session timestamp incorrect';end if;
    perform public.begin_robotics_session(canceled,school);
    perform public.cancel_robotics_session_start(canceled,school);
    begin
      perform public.save_robotics_session(canceled,school,c,d,30,'Canceled','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present'),jsonb_build_object('student_id',student2,'status','present')),false,null);
      raise exception 'Canceled start was incorrectly accepted';
    exception when invalid_parameter_value then null;end;
    begin
      perform public.save_robotics_session(session2,school,c,d,30,'Incomplete','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','absent')),false,null);
      raise exception 'Incomplete roster was incorrectly accepted';
    exception when invalid_parameter_value then null;end;
    perform public.save_robotics_session(session2,school,c,d,30,'Test session 2','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','absent'),jsonb_build_object('student_id',student2,'status','late')),false,null);
    select updated_at into v from public.robotics_sessions where id=session1;
    begin
      perform public.save_robotics_session(session1,school,c,d-1,60,'Bad date','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present')),true,v);
      raise exception 'Captured start date could be changed';
    exception when invalid_parameter_value then null;end;
    perform public.save_robotics_session(session1,school,c,d,60,'Corrected topic','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present')),true,v);
    select count(*) into n from public.robotics_session_attendance where session_id=session1;
    if n<>1 then raise exception 'Original roster changed during correction';end if;
    if (select started_at from public.robotics_sessions where id=session1) is distinct from first_start then raise exception 'Correction changed start time';end if;
    reset role;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',au,'session_id',ats,'role','authenticated')::text,true);
    perform set_config('request.jwt.claim.sub',au::text,true);
    set local role authenticated;
    result:=public.robotics_session_analytics(school,d,d);
    select count(*) into n from public.robotics_sessions s join public.schools sc on s.school_id=sc.id where s.id in(session1,session2) and sc.name='Transactional session school';
    if n<>2 then raise exception 'Admin school name inaccessible';end if;
    select count(*) into n from jsonb_array_elements(result->'sessions') s where s->>'id'=session1::text and (s->>'started_at')::timestamptz=first_start;
    if n<>1 then raise exception 'Analytics missing start time';end if;
    begin
      perform public.begin_robotics_session(gen_random_uuid(),school);
      raise exception 'Admin was incorrectly allowed to start';
    exception when insufficient_privilege then null;end;
    select count(*) into n from jsonb_array_elements(result->'sessions') s where s->>'class_id'=c::text;
    if n<>2 then raise exception 'Same-day sessions not preserved';end if;
    select count(*) into n from jsonb_array_elements(result->'students') s where s->>'student_id'=student1::text and (s->>'present')::int=1 and (s->>'absent')::int=1 and (s->>'attended_minutes')::int=60 and (s->>'offered_minutes')::int=90;
    if n<>1 then raise exception 'Student learning time incorrect';end if;
    select count(*) into n from jsonb_array_elements(result->'students') s where s->>'student_id'=student2::text and (s->>'late')::int=1 and (s->>'absent')::int=0 and (s->>'offered_minutes')::int=30 and (s->>'attended_minutes')::int=30;
    if n<>1 then raise exception 'Late joiner incorrectly marked absent or hour total wrong';end if;
    select count(*) into n from jsonb_array_elements(result->'trainers') s where s->>'class_id'=c::text and (s->>'sessions')::int=2 and (s->>'teaching_minutes')::int=90 and (s->>'students_reached')::int=2;
    if n<>1 then raise exception 'Trainer totals incorrect';end if;
    begin
      perform public.save_robotics_session(gen_random_uuid(),school,c,d,30,'Admin should not record','',jsonb_build_array(jsonb_build_object('student_id',student1,'status','present')),false,null);
      raise exception 'Admin was incorrectly allowed to record';
    exception when insufficient_privilege then null;end;
    -- An unaffiliated authenticated identity may neither read nor aggregate the data.
    perform set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}',true);
    perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000000',true);
    begin
      perform public.begin_robotics_session(gen_random_uuid(),school);
      raise exception 'Unauthorized identity allowed to start';
    exception when insufficient_privilege then null;end;
    select count(*) into n from public.robotics_sessions where id in(session1,session2);
    if n<>0 then raise exception 'Session RLS exposed data';end if;
    begin
      perform public.robotics_session_analytics(school,d,d);
      raise exception 'Analytics exposed data to unauthorized role';
    exception when insufficient_privilege then null;end;
    reset role;
    worked:=true;raise exception using errcode='ZX001',message='Roll back synthetic sessions and identities';
  exception when sqlstate 'ZX001' then null;end;
  if not worked or exists(select 1 from public.classes where id=c) or exists(select 1 from public.robotics_sessions where id in(session1,session2)) or exists(select 1 from auth.users where id=tu) then raise exception 'Test did not roll back';end if;
end $test$;
