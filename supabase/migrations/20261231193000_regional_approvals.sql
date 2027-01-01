begin;
alter table public.regional_manager_scopes add column can_approve boolean not null default false;
alter table public.audit_log drop constraint audit_log_actor_role_check;
alter table public.audit_log add constraint audit_log_actor_role_check check(actor_role in ('admin','trainer','service_provider','school_coordinator','regional_manager'));
alter table public.issue_approval_history drop constraint issue_approval_history_actor_role_check;
alter table public.issue_approval_history add constraint issue_approval_history_actor_role_check check(actor_role in ('admin','trainer','service_provider','regional_manager'));
create function cyient_private.reset_region_approval() returns trigger language plpgsql set search_path='' as $$
begin if old.region is distinct from new.region then new.can_approve:=false; end if; return new; end $$;
create trigger reset_region_approval before update on public.regional_manager_scopes for each row execute function cyient_private.reset_region_approval();
create function cyient_private.can_regional_approve(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(cyient_private.current_staff_role()='regional_manager' and exists(
 select 1 from public.regional_manager_scopes g join public.schools s on lower(trim(s.region))=g.region
 where g.staff_id=cyient_private.current_staff_id() and g.can_approve and s.id=target and s.is_active and s.deleted_at is null),false)
$$;
create function cyient_private.set_regional_approval_access(target uuid,enabled boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare prior boolean;
begin
 if cyient_private.current_staff_role() is distinct from 'admin' or enabled is null then raise exception 'Administrator access required' using errcode='42501'; end if;
 select g.can_approve into prior from public.regional_manager_scopes g join public.staff_profiles p on p.id=g.staff_id
 where g.staff_id=target and p.role='regional_manager' and p.is_active and p.deleted_at is null for update of g;
 if not found then raise exception 'Grant an active regional scope first';end if;
 update public.regional_manager_scopes set can_approve=enabled where staff_id=target;
 insert into public.audit_log(table_name,record_id,action,actor_id,actor_role,old_values,new_values) values
 ('regional_manager_scopes',target,'update',cyient_private.current_staff_id(),'admin',jsonb_build_object('can_approve',prior),jsonb_build_object('can_approve',enabled));
 return target;
end $$;
create function public.set_regional_approval_access(target uuid,enabled boolean) returns uuid language sql security invoker set search_path='' as $$select cyient_private.set_regional_approval_access(target,enabled)$$;

create function cyient_private.regional_decide_approval(kind text,request_id uuid,approve boolean,note text) returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=cyient_private.current_staff_id(); school uuid; l public.leave_requests%rowtype; r public.attendance_regularizations%rowtype; i public.issue_reports%rowtype; raw public.trainer_attendance%rowtype; scope_region text;
begin
 if cyient_private.current_staff_role() is distinct from 'regional_manager' or actor is null or approve is null or coalesce(length(note),0)>1000 or (not approve and coalesce(length(trim(note)),0)<1) then raise exception 'Regional approval access or decision invalid' using errcode='42501';end if;
 select region into scope_region from public.regional_manager_scopes where staff_id=actor and can_approve for share;
 if not found then raise exception 'Regional approval access required' using errcode='42501';end if;
 if kind='leave' then select * into l from public.leave_requests where id=request_id and status='pending' and deleted_at is null for update; school:=l.school_id;
 elsif kind='regularization' then select * into r from public.attendance_regularizations where id=request_id and status='pending' for update; school:=r.school_id;
 elsif kind='issue' then select * into i from public.issue_reports where id=request_id and status='pending_admin_approval' and deleted_at is null for update; school:=i.school_id;
 else raise exception 'Invalid approval kind'; end if;
 if school is null or not exists(select 1 from public.schools s where s.id=school and s.is_active and s.deleted_at is null and lower(trim(s.region))=scope_region for share) then raise exception 'Request unavailable in your region' using errcode='42501';end if;
 if kind='leave' then
 update public.leave_requests set status=case when approve then 'approved' else 'rejected' end,approved_by=actor,approved_at=clock_timestamp(),rejection_reason=case when not approve then trim(note) end where id=request_id;
 elsif kind='regularization' then
 if date_trunc('month',r.attendance_date::timestamp)<>date_trunc('month',clock_timestamp() at time zone 'Asia/Kolkata') then raise exception 'The month is closed; the approval deadline has passed';end if;
 select * into raw from public.trainer_attendance where trainer_id=r.trainer_id and school_id=r.school_id and attendance_date=r.attendance_date;
 if approve and (raw.check_in_time is distinct from r.original_in or raw.check_out_time is distinct from r.original_out) then raise exception 'Actual punches changed; reject and request resubmission';end if;
 update public.attendance_regularizations set status=case when approve then 'approved' else 'rejected' end,reviewed_by=actor,reviewed_at=clock_timestamp(),decision_note=nullif(trim(note),'') where id=request_id;
 else
 update public.issue_reports set status=case when approve then 'approved' else 'rejected' end,current_approval_stage=null,rejection_reason=case when not approve then trim(note) end where id=request_id;
 insert into public.issue_approval_history(issue_report_id,actor_id,actor_role,action,rejection_reason) values(request_id,actor,'regional_manager',case when approve then 'approved' else 'rejected' end,case when not approve then trim(note) end);
 end if;
 return request_id;
end $$;
create function public.regional_decide_approval(kind text,request_id uuid,approve boolean,note text) returns uuid language sql security invoker set search_path='' as $$select cyient_private.regional_decide_approval(kind,request_id,approve,note)$$;

create function cyient_private.regional_approval_page(kind text,page integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if cyient_private.current_staff_role() is distinct from 'regional_manager' or not exists(select 1 from public.regional_manager_scopes where staff_id=cyient_private.current_staff_id() and can_approve) then raise exception 'Regional approval access has not been granted' using errcode='42501';end if;
 if kind not in ('leave','regularization','issue') or kind is null or page is null or page not between 0 and 100000 then raise exception 'Invalid approval query';end if;
 with rows as (
 select 'leave' k,l.id,l.created_at submitted,jsonb_build_object('id',l.id,'school',s.name,'trainer',p.full_name,'summary',l.start_date||' – '||l.end_date,'reason',l.reason,'submitted',l.created_at,'proof',false,'evidenceCount',0) obj from public.leave_requests l join public.schools s on s.id=l.school_id left join public.staff_profiles p on p.id=l.trainer_id where l.status='pending' and l.deleted_at is null and cyient_private.can_regional_approve(s.id)
 union all
 select 'regularization',r.id,r.submitted_at,jsonb_build_object('id',r.id,'school',s.name,'trainer',p.full_name,'summary',r.attendance_date||' · '||replace(r.category,'_',' '),'reason',r.reason,'submitted',r.submitted_at,'proof',r.proof_path is not null,'evidenceCount',0,'requestedIn',r.requested_in,'requestedOut',r.requested_out) from public.attendance_regularizations r join public.schools s on s.id=r.school_id left join public.staff_profiles p on p.id=r.trainer_id where r.status='pending' and cyient_private.can_regional_approve(s.id)
 union all
 select 'issue',i.id,i.created_at,jsonb_build_object('id',i.id,'school',s.name,'trainer',p.full_name,'summary',replace(i.category,'_',' '),'reason',i.description,'submitted',i.created_at,'proof',false,'evidenceCount',coalesce(cardinality(i.before_photo_urls),0)+coalesce(cardinality(i.after_photo_urls),0)) from public.issue_reports i join public.schools s on s.id=i.school_id left join public.staff_profiles p on p.id=i.trainer_id where i.status='pending_admin_approval' and i.deleted_at is null and cyient_private.can_regional_approve(s.id)
 ), selected as (select * from rows where k=kind order by submitted,id limit 25 offset page*25)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(obj order by submitted,id) from selected),'[]'::jsonb),'count',(select count(*) from rows where k=kind),'pageSize',25,'counts',jsonb_build_object('leave',(select count(*) from rows where k='leave'),'regularization',(select count(*) from rows where k='regularization'),'issue',(select count(*) from rows where k='issue'))) into result;
 return result;
end $$;
create function public.regional_approval_page(kind text,page integer) returns jsonb language sql security invoker set search_path='' as $$select cyient_private.regional_approval_page(kind,page)$$;
create function cyient_private.regional_approval_proof(kind text,request_id uuid,idx integer) returns text language sql stable security definer set search_path='' as $$
 select case when kind='regularization' then (select proof_path from public.attendance_regularizations where id=request_id and status='pending' and cyient_private.can_regional_approve(school_id))
 when kind='issue' and idx between 0 and 9 then (select (coalesce(before_photo_urls,'{}'::text[])||coalesce(after_photo_urls,'{}'::text[]))[idx+1] from public.issue_reports where id=request_id and status='pending_admin_approval' and deleted_at is null and cyient_private.can_regional_approve(school_id)) end
$$;
create function public.regional_approval_proof(kind text,request_id uuid,idx integer) returns text language sql security invoker set search_path='' as $$select cyient_private.regional_approval_proof(kind,request_id,idx)$$;
create function cyient_private.regional_proof_allowed(bucket text,path text) returns boolean language sql stable security definer set search_path='' as $$
 select (bucket='attendance-proof' and exists(select 1 from public.attendance_regularizations where proof_path=path and status='pending' and cyient_private.can_regional_approve(school_id))) or
 (bucket='issue-photos' and exists(select 1 from public.issue_reports where status='pending_admin_approval' and deleted_at is null and (path=any(before_photo_urls) or path=any(after_photo_urls)) and cyient_private.can_regional_approve(school_id)))
$$;
create policy regional_approval_evidence on storage.objects for select to authenticated using (cyient_private.regional_proof_allowed(bucket_id,name));
do $$declare fn regprocedure;begin
 foreach fn in array array['cyient_private.can_regional_approve(uuid)'::regprocedure,'cyient_private.set_regional_approval_access(uuid,boolean)'::regprocedure,'public.set_regional_approval_access(uuid,boolean)'::regprocedure,'cyient_private.regional_decide_approval(text,uuid,boolean,text)'::regprocedure,'public.regional_decide_approval(text,uuid,boolean,text)'::regprocedure,'cyient_private.regional_approval_page(text,integer)'::regprocedure,'public.regional_approval_page(text,integer)'::regprocedure,'cyient_private.regional_approval_proof(text,uuid,integer)'::regprocedure,'public.regional_approval_proof(text,uuid,integer)'::regprocedure,'cyient_private.regional_proof_allowed(text,text)'::regprocedure] loop
 execute format('revoke all on function %s from public, anon, authenticated',fn);
 execute format('grant execute on function %s to authenticated',fn);
 end loop;
end$$;
commit;
