-- Phase 2 rollback before activation only. Never use after new records exist.
-- Stop the rollout and use forward fixes once Phase 2 is in use.
begin;
lock table public.regional_manager_scopes, public.report_email_preferences, public.report_email_deliveries, public.audit_log, public.issue_approval_history, public.push_delivery_log in access exclusive mode;
do $$
begin
 if exists(select 1 from public.regional_manager_scopes)
 or exists(select 1 from public.report_email_preferences)
 or exists(select 1 from public.report_email_deliveries)
 or exists(select 1 from public.audit_log where actor_role not in ('admin','trainer','service_provider'))
 or exists(select 1 from public.issue_approval_history where actor_role not in ('admin','trainer','service_provider'))
 or exists(select 1 from public.push_delivery_log where receipt_status is not null or receipt_checked_at is not null)
 then raise exception 'Phase 2 contains new data; use a forward fix, not rollback'; end if;
 if to_regclass('cron.job') is not null then
  if exists(select 1 from cron.job where jobname in ('cyient-push-dispatch','cyient-report-email-dispatch') and active)
  then raise exception 'Pause dispatch schedules before rollback'; end if;
 end if;
end $$;
drop function public.claim_report_email(integer);
drop function public.report_email_preference(boolean);
drop function cyient_private.report_email_preference(boolean);
drop table public.report_email_deliveries;
drop table public.report_email_preferences;
drop policy regional_approval_evidence on storage.objects;
drop function public.set_regional_approval_access(uuid,boolean);
drop function public.regional_decide_approval(text,uuid,boolean,text);
drop function public.regional_approval_page(text,integer);
drop function public.regional_approval_proof(text,uuid,integer);
drop function cyient_private.set_regional_approval_access(uuid,boolean);
drop function cyient_private.regional_decide_approval(text,uuid,boolean,text);
drop function cyient_private.regional_approval_page(text,integer);
drop function cyient_private.regional_approval_proof(text,uuid,integer);
drop function cyient_private.regional_proof_allowed(text,text);
drop function cyient_private.can_regional_approve(uuid);
drop trigger reset_region_approval on public.regional_manager_scopes;
drop function cyient_private.reset_region_approval();
alter table public.issue_approval_history drop constraint issue_approval_history_actor_role_check;
alter table public.issue_approval_history add constraint issue_approval_history_actor_role_check CHECK ((actor_role = ANY (ARRAY['admin'::text, 'trainer'::text, 'service_provider'::text])));
alter table public.audit_log drop constraint audit_log_actor_role_check;
alter table public.audit_log add constraint audit_log_actor_role_check CHECK ((actor_role = ANY (ARRAY['admin'::text, 'trainer'::text, 'service_provider'::text])));
drop trigger clear_region_on_assignment_change on public.oversight_school_assignments;
drop trigger clear_region_on_role_change on public.staff_profiles;
drop function cyient_private.clear_dynamic_region();
drop function public.set_regional_manager_scope(uuid,text);
drop function cyient_private.set_regional_manager_scope(uuid,text);
CREATE OR REPLACE FUNCTION cyient_private.can_view_school_summary(target uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(cyient_private.current_staff_role()='admin' or (
 cyient_private.current_staff_role() in ('school_coordinator','regional_manager') and exists(select 1 from public.oversight_school_assignments a where a.school_id=target and a.staff_id=cyient_private.current_staff_id())
 and exists(select 1 from public.schools s where s.id=target and s.is_active and s.deleted_at is null)),false)
$function$;
CREATE OR REPLACE FUNCTION cyient_private.generate_scheduled_updates(run_day date DEFAULT ((now() AT TIME ZONE 'Asia/Kolkata'::text))::date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end$function$;
drop table public.regional_manager_scopes;
drop index public.push_receipt_pending_idx;
alter table public.push_delivery_log drop column receipt_status, drop column receipt_checked_at;
commit;

