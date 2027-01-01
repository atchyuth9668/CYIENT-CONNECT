-- Explicit opt-in deployment script. NOT an automatic migration.
-- Run only as postgres on the verified production project after completing
-- credential provisioning and a private device test. Do not paste secrets here.
-- Required Vault names: cyient_push_anon_jwt (public legacy anon JWT),
-- cyient_push_dispatch_secret (dedicated 256-bit secret). Keep gateway JWT on.
begin;
create extension if not exists pg_net;
create extension if not exists pg_cron;
do $$
begin
 if (select count(*) from vault.decrypted_secrets where name='cyient_push_anon_jwt' and length(decrypted_secret)>40)<>1
 or (select count(*) from vault.decrypted_secrets where name='cyient_push_dispatch_secret' and decrypted_secret ~ '^[0-9a-f]{64}$')<>1
 then raise exception 'Provision the dedicated dispatch secret in Vault before activation'; end if;
end $$;
create or replace function cyient_private.invoke_push_dispatch() returns bigint
language plpgsql security definer set search_path='' as $$
declare token text; dispatch_secret text; request_id bigint;
begin
 select decrypted_secret into strict token from vault.decrypted_secrets where name='cyient_push_anon_jwt';
 select decrypted_secret into strict dispatch_secret from vault.decrypted_secrets where name='cyient_push_dispatch_secret';
 if dispatch_secret !~ '^[0-9a-f]{64}$' then raise exception 'Push dispatch is not configured';end if;
 select net.http_post(
  url:='https://fhjbbcoqyefetqpggnvo.supabase.co/functions/v1/push-dispatch',
  headers:=jsonb_build_object('Authorization','Bearer '||token,'x-dispatch-secret',dispatch_secret,'Content-Type','application/json'),
  body:='{}'::jsonb,timeout_milliseconds:=20000
 ) into request_id;
 return request_id;
end $$;
revoke all on function cyient_private.invoke_push_dispatch() from public,anon,authenticated,service_role;
-- This cron name is stable; reruns replace the same schedule rather than adding jobs.
select cron.schedule('cyient-push-dispatch','*/5 * * * *','select cyient_private.invoke_push_dispatch();');
commit;
-- To pause: select cron.unschedule('cyient-push-dispatch');
