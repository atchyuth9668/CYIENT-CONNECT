-- Synthetic identities and rows; run in a transaction and roll back.
do $test$
declare a uuid; ats text; t uuid:=gen_random_uuid(); u uuid:=gen_random_uuid(); t2 uuid:=gen_random_uuid(); u2 uuid:=gen_random_uuid();
 s uuid:=gen_random_uuid(); s2 uuid:=gen_random_uuid(); raw_id uuid; raw_prior uuid:=gen_random_uuid(); request_id uuid:=gen_random_uuid(); expired uuid:=gen_random_uuid();
 d date:=(clock_timestamp() at time zone 'Asia/Kolkata')::date; prior date; closed_day date; m date; result jsonb; captured timestamptz; original_in timestamptz; original_out timestamptz; bad boolean;
begin
 m:=date_trunc('month',d::timestamp)::date;prior:=greatest(m,d-1);closed_day:=m-1;
 select user_id into a from public.staff_profiles where role='admin' and is_active and deleted_at is null and user_id is not null limit 1;
 select id::text into ats from auth.sessions where user_id=a order by created_at desc limit 1;
 if a is null then raise exception 'Admin test prerequisite missing';end if;
 begin
 insert into auth.users(id,email,aud,role,raw_app_meta_data,raw_user_meta_data) values(u,'att-test-'||u||'@invalid.invalid','authenticated','authenticated','{}','{}'),(u2,'att-test-'||u2||'@invalid.invalid','authenticated','authenticated','{}','{}');
 insert into public.schools(id,name,code,latitude,longitude) values(s,'Test school one','TEST-'||s,0,0),(s2,'Test school two','TEST-'||s2,0,0);
 insert into public.staff_profiles(id,user_id,school_id,role,full_name) values(t,u,s,'trainer','Transactional trainer 1'),(t2,u2,s2,'trainer','Transactional trainer 2');
 update public.trainer_assignments set started_on=least(prior,d-2) where trainer_id in(t,t2);
 update cyient_private.attendance_policy set effective_on=least(prior,d-2);
 if prior=d then raise exception 'Run day-specific test after first day of month';end if;
 original_in:=(prior+time '10:00') at time zone 'Asia/Kolkata';original_out:=(prior+time '15:30') at time zone 'Asia/Kolkata';
 insert into public.trainer_attendance(id,trainer_id,school_id,check_in_time,check_out_time,status,idempotency_key) values(raw_prior,t,s,original_in,original_out,'late','test-past-'||raw_prior);
 insert into public.leave_requests(trainer_id,school_id,start_date,end_date,reason,status,idempotency_key) values(t2,s2,d-2,d-2,'Test approved leave','approved','test-leave-'||t2);
 insert into public.attendance_regularizations(id,trainer_id,school_id,attendance_date,category,reason,requested_in,requested_out) values(expired,t,s,closed_day,'missed_both','Test expired request',(closed_day+time '09:30') at time zone 'Asia/Kolkata',(closed_day+time '16:30') at time zone 'Asia/Kolkata');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);perform set_config('request.jwt.claim.sub',u::text,true);set local role authenticated;
 -- Forged timestamp is replaced by server clock; GPS and shift are validated.
 insert into public.trainer_attendance(trainer_id,school_id,check_in_time,check_in_latitude,check_in_longitude,gps_accuracy_meters,status,idempotency_key)
 values(t,s,'2000-01-01T00:00Z',0,0,10,'present','forged') returning id,check_in_time into raw_id,captured;
 if (captured at time zone 'Asia/Kolkata')::date<>d or abs(extract(epoch from clock_timestamp()-captured))>10 then raise exception 'Server clock-in failed';end if;
 if (select status from public.trainer_attendance where id=raw_id)<>(case when (captured at time zone 'Asia/Kolkata')::time>time '09:30' then 'late' else 'present' end) then raise exception 'Shift classification failed';end if;
 bad:=false;begin
 update public.trainer_attendance set check_out_time=clock_timestamp() where id=raw_id;
 exception when others then bad:=true;end;if not bad then raise exception 'Checkout without GPS accepted';end if;
 bad:=false;begin
 update public.trainer_attendance set check_out_time=clock_timestamp(),check_out_latitude=1,check_out_longitude=1,check_out_accuracy_meters=10 where id=raw_id;
 exception when others then bad:=true;end;if not bad then raise exception 'Outside-region checkout accepted';end if;
 bad:=false;begin
 update public.trainer_attendance set check_in_time=clock_timestamp(),check_out_time=clock_timestamp(),check_out_latitude=0,check_out_longitude=0,check_out_accuracy_meters=10 where id=raw_id;
 exception when others then bad:=true;end;if not bad then raise exception 'Original punch altered';end if;
 update public.trainer_attendance set check_out_time='2000-01-01T00:00Z',check_out_latitude=0,check_out_longitude=0,check_out_accuracy_meters=10 where id=raw_id;
 if not exists(select 1 from public.trainer_attendance where id=raw_id and check_in_time=captured and check_out_time>=captured and check_out_distance_meters=0) then raise exception 'Checkout not saved with original clock-in and verified GPS';end if;
 result:=public.attendance_month(m,null,t2);
 if exists(select 1 from jsonb_array_elements(result->'rows') r where r->>'trainer_id'<>t::text) then raise exception 'Trainer could see another trainer';end if;
 if not exists(select 1 from jsonb_array_elements(result->'rows') r where r->>'attendance_date'=prior::text and r->>'raw_status'='late_early') then raise exception 'Late and early classification failed';end if;
 bad:=false;begin
 perform public.submit_attendance_regularization(gen_random_uuid(),s2,prior,'missed_both','Unauthorized school',time '09:30',time '16:30',null);
 exception when others then bad:=true;end;if not bad then raise exception 'Cross-school request accepted';end if;
 bad:=false;begin
 perform public.submit_attendance_regularization(gen_random_uuid(),s,closed_day,'missed_both','Closed month',time '09:30',time '16:30',null);
 exception when others then bad:=true;end;if not bad then raise exception 'Closed-month request accepted';end if;
 bad:=false;begin
 perform public.submit_attendance_regularization(gen_random_uuid(),s,prior,'multiple_exceptions','Invalid proof file',time '10:00',time '15:30','invalid.pdf');
 exception when others then bad:=true;end;if not bad then raise exception 'Unverified proof accepted';end if;
 perform public.submit_attendance_regularization(request_id,s,prior,'multiple_exceptions','Test exception explanation',time '10:00',time '15:30',null);
 if public.submit_attendance_regularization(request_id,s,prior,'multiple_exceptions','Test exception explanation',time '10:00',time '15:30',null)<>request_id then raise exception 'Request retry failed';end if;
 bad:=false;begin
 perform public.review_attendance_regularization(request_id,true,'Trainer cannot approve');
 exception when others then bad:=true;end;if not bad then raise exception 'Self-approval accepted';end if;
 reset role;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u2,'role','authenticated')::text,true);perform set_config('request.jwt.claim.sub',u2::text,true);set local role authenticated;
 insert into public.trainer_attendance(trainer_id,school_id,check_out_time,check_out_latitude,check_out_longitude,check_out_accuracy_meters,idempotency_key) values(t2,s2,clock_timestamp(),0,0,10,'missed-in') returning id into raw_id;
 if not exists(select 1 from public.trainer_attendance where id=raw_id and check_in_time is null and check_out_time is not null and attendance_date=d) then raise exception 'Missed check-in checkout not recorded';end if;
 if exists(select 1 from public.attendance_regularizations where id=request_id) then raise exception 'Request RLS failure';end if;
 reset role;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'session_id',ats,'role','authenticated')::text,true);perform set_config('request.jwt.claim.sub',a::text,true);set local role authenticated;
 perform public.review_attendance_regularization(request_id,true,'Approved reason');
 if not exists(select 1 from public.attendance_regularizations where id=request_id and status='approved' and reviewed_at is not null) then raise exception 'Approval failed';end if;
 if not exists(select 1 from public.trainer_attendance x where id=raw_prior and x.check_in_time=original_in and x.check_out_time=original_out) then raise exception 'Approval rewrote actual punches';end if;
 bad:=false;begin
 perform public.review_attendance_regularization(expired,true,'Late review');
 exception when others then bad:=true;end;if not bad then raise exception 'Closed-month approval accepted';end if;
 perform public.set_attendance_calendar(s2,prior,null,false,'Test holiday');
 perform public.set_attendance_calendar(s,d,array[1,2,3,4,5]::smallint[],null,null);
 result:=public.attendance_month(m,null,null);
 if not exists(select 1 from jsonb_array_elements(result->'rows') r where r->>'trainer_id'=t::text and r->>'attendance_date'=prior::text and r->>'status'='regularized' and r->>'raw_status'='late_early') then raise exception 'Approved report status not preserved';end if;
 if not exists(select 1 from jsonb_array_elements(result->'rows') r where r->>'trainer_id'=t2::text and r->>'attendance_date'=d::text and r->>'status'='missed_in') then raise exception 'Missing check-in report status failed';end if;
 if not exists(select 1 from jsonb_array_elements(result->'rows') r where r->>'trainer_id'=t2::text and r->>'attendance_date'=prior::text and r->>'status'='holiday') then raise exception 'Holiday integration failed';end if;
 if not exists(select 1 from jsonb_array_elements(result->'rows') r where r->>'trainer_id'=t2::text and r->>'attendance_date'=(d-2)::text and r->>'status'='leave') then raise exception 'Approved leave integration failed';end if;
 reset role;
 raise exception using errcode='ZX001',message='Synthetic attendance verification complete; roll back test rows';
 exception when sqlstate 'ZX001' then null;
 end;
end $test$;
