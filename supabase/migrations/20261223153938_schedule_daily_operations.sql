begin;
create extension if not exists pg_cron;
select cron.schedule('cyient-daily-operations','30 2 * * *','select public.generate_scheduled_updates();');
commit;
