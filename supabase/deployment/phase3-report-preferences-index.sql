-- Reviewed additive index only; no row changes or access grant changes.
-- Re-run safe. Apply to verified target after testing; keep existing indexes.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
create index if not exists report_email_preferences_auth_user_idx
 on public.report_email_preferences(auth_user_id);
commit;
