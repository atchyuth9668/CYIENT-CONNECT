begin;
-- Emails contain a generic sign-in link, not report attachments or school/student data.
create table public.report_email_preferences(
 staff_id uuid primary key references public.staff_profiles(id) on delete cascade,
 auth_user_id uuid not null references auth.users(id) on delete cascade,
 confirmed_email text not null, enabled_at timestamptz not null default now()
);
create table public.report_email_deliveries(
 id uuid primary key default gen_random_uuid(),
 staff_id uuid not null references public.staff_profiles(id) on delete cascade,
 report_day date not null, claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in ('claimed','accepted','failed')),
 provider_id text, completed_at timestamptz, unique(staff_id,report_day)
);
alter table public.report_email_preferences enable row level security;
alter table public.report_email_deliveries enable row level security;
revoke all on public.report_email_preferences,public.report_email_deliveries from public,anon,authenticated;
grant select,update on public.report_email_deliveries to service_role;
create function cyient_private.report_email_preference(enabled boolean default null) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=cyient_private.current_staff_id(); email_address text;
begin
 if actor is null or cyient_private.current_staff_role() not in ('admin','regional_manager','school_coordinator') then raise exception 'Report access required' using errcode='42501';end if;
 select u.email into email_address from auth.users u join public.staff_profiles p on p.user_id=u.id where u.id=auth.uid() and p.id=actor and u.email_confirmed_at is not null and lower(p.email)=lower(u.email);
 if enabled is false then delete from public.report_email_preferences where staff_id=actor;return false;end if;
 if enabled is true then
 if email_address is null then raise exception 'Verify your account email before enabling report emails';end if;
 insert into public.report_email_preferences(staff_id,auth_user_id,confirmed_email) values(actor,auth.uid(),email_address) on conflict(staff_id) do update set auth_user_id=excluded.auth_user_id,confirmed_email=excluded.confirmed_email,enabled_at=now();
 end if;
 return exists(select 1 from public.report_email_preferences where staff_id=actor and auth_user_id=auth.uid() and confirmed_email=email_address);
end $$;
create function public.report_email_preference(enabled boolean default null) returns boolean language sql security invoker set search_path='' as $$select cyient_private.report_email_preference(enabled)$$;
revoke all on function cyient_private.report_email_preference(boolean),public.report_email_preference(boolean) from public,anon,authenticated;
grant execute on function cyient_private.report_email_preference(boolean),public.report_email_preference(boolean) to authenticated;

create function public.claim_report_email(batch_size integer default 25) returns table(delivery_id uuid,email text)
language plpgsql security definer set search_path='' as $$
declare day_ist date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
begin
 if batch_size is null or batch_size not between 1 and 25 then raise exception 'Invalid batch size';end if;
 return query with candidates as (
 select g.staff_id,u.email from public.report_email_preferences g join public.staff_profiles p on p.id=g.staff_id and p.user_id=g.auth_user_id
 join auth.users u on u.id=p.user_id and u.email=g.confirmed_email and u.email_confirmed_at is not null
 where p.is_active and p.deleted_at is null and lower(p.email)=lower(u.email) and p.role in ('admin','school_coordinator','regional_manager')
 and not exists(select 1 from public.report_email_deliveries d where d.staff_id=g.staff_id and d.report_day=day_ist)
 and exists(select 1 from public.staff_notifications n join public.school_report_snapshots r on r.id=n.target_id join public.schools s on s.id=r.school_id
  where n.recipient_id=g.staff_id and n.kind='report' and n.created_at>=g.enabled_at and (n.created_at at time zone 'Asia/Kolkata')::date=day_ist
   and s.is_active and s.deleted_at is null and (p.role='admin' or
    case when p.role='regional_manager' and exists(select 1 from public.regional_manager_scopes x where x.staff_id=p.id)
    then exists(select 1 from public.regional_manager_scopes x where x.staff_id=p.id and x.region=lower(trim(s.region)))
    else exists(select 1 from public.oversight_school_assignments a where a.staff_id=p.id and a.school_id=s.id) end))
 order by g.staff_id limit batch_size for update of g skip locked
 ), claimed as (
 insert into public.report_email_deliveries(staff_id,report_day) select staff_id,day_ist from candidates on conflict(staff_id,report_day) do nothing returning id,staff_id
 ) select c.id,a.email from claimed c join candidates a on a.staff_id=c.staff_id;
end $$;
revoke all on function public.claim_report_email(integer) from public,anon,authenticated;
grant execute on function public.claim_report_email(integer) to service_role;
commit;
