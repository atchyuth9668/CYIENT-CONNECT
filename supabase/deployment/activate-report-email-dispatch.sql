-- Explicit opt-in deployment script. NOT an automatic migration.
-- Run only as postgres on the verified production project after completing
-- credential provisioning and a private recipient email test. Do not paste secrets here.
-- Required Vault names: cyient_report_email_service_role_jwt, cyient_report_email_dispatch_secret.
begin;
create extension if not exists pg_net;
create extension if not exists pg_cron;
do $$
begin
 if (select count(*) from vault.decrypted_secrets where name='cyient_report_email_service_role_jwt' and length(decrypted_secret)>40)<>1
 or (select count(*) from vault.decrypted_secrets where name='cyient_report_email_dispatch_secret' and length(decrypted_secret)>=32)<>1
 then raise exception 'Provision both dispatch secrets in Vault before activation'; end if;
end $$;
create or replace function cyient_private.invoke_report_email_dispatch() returns bigint
language plpgsql security definer set search_path='' as $$
declare token text; dispatch_secret text; request_id bigint;
begin
 select decrypted_secret into strict token from vault.decrypted_secrets where name='cyient_report_email_service_role_jwt';
 select decrypted_secret into strict dispatch_secret from vault.decrypted_secrets where name='cyient_report_email_dispatch_secret';
 if length(token)<40 or length(dispatch_secret)<32 then raise exception 'Report email dispatch is not configured';end if;
 select net.http_post(
  url:='https://fhjbbcoqyefetqpggnvo.supabase.co/functions/v1/report-email-dispatch',
  headers:=jsonb_build_object('Authorization','Bearer '||token,'x-dispatch-secret',dispatch_secret,'Content-Type','application/json'),
  body:='{}'::jsonb,timeout_milliseconds:=20000
 ) into request_id;
 return request_id;
end $$;
revoke all on function cyient_private.invoke_report_email_dispatch() from public,anon,authenticated,service_role;
-- This cron name is stable; reruns replace the same schedule rather than adding jobs.
select cron.schedule('cyient-report-email-dispatch','*/10 * * * *','select cyient_private.invoke_report_email_dispatch();');
commit;
-- To pause: select cron.unschedule('cyient-report-email-dispatch');
