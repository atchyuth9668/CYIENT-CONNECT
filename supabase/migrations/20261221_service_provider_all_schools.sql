-- Providers resolve issues at every active school, without materialized school assignments.
begin;
create or replace function cyient_private.can_access_school(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(cyient_private.current_staff_role() = 'admin' or (
    exists(select 1 from public.schools s where s.id = target and s.is_active and s.deleted_at is null)
    and (cyient_private.current_staff_school() = target
      or cyient_private.current_staff_role() = 'service_provider')
  ), false)
$$;

-- Keep the original RPC signature, including school_ids, for older clients.
-- school_ids is intentionally ignored; no assignment rows are needed.
create or replace function public.save_service_provider(
  provider_id uuid, provider_data jsonb, school_ids uuid[], login_user_id uuid default null
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
  target public.staff_profiles%rowtype;
  saved_id uuid;
  given_name text := trim(coalesce(provider_data->>'full_name',''));
  given_phone text := trim(coalesce(provider_data->>'phone',''));
  given_email text := lower(trim(coalesce(provider_data->>'email','')));
  active boolean := coalesce((provider_data->>'is_active')::boolean,true);
begin
  if (select cyient_private.current_staff_role()) is distinct from 'admin' then
    raise exception 'Administrator access required';
  end if;
  if length(given_name) not between 1 and 150 or given_phone !~ '^\+?[0-9 ()-]{7,25}$'
    or length(regexp_replace(given_phone,'[^0-9]','','g')) not between 7 and 15
    or given_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(given_email)>254 then
    raise exception 'Enter a valid service provider name, mobile number and email';
  end if;
  if exists(select 1 from public.staff_profiles p where lower(p.email)=given_email and p.id is distinct from provider_id) then
    raise exception 'This email already belongs to a staff profile';
  end if;

  if provider_id is null then
    if login_user_id is null then raise exception 'A login account is required'; end if;
    insert into public.staff_profiles(full_name,phone,email,role,school_id,user_id,is_active)
      values(given_name,given_phone,given_email,'service_provider',null,login_user_id,active)
      returning id into saved_id;
  else
    select * into target from public.staff_profiles p
      where p.id=provider_id and p.role='service_provider' and p.deleted_at is null for update;
    if not found then raise exception 'Service provider not found'; end if;
    if login_user_id is not null then raise exception 'Cannot change a linked login here'; end if;
    if target.user_id is not null and lower(coalesce(target.email,'')) is distinct from given_email then
      raise exception 'The linked login email cannot be changed here';
    end if;
    -- Clear the legacy single-school field; access is role-based.
    update public.staff_profiles set full_name=given_name,phone=given_phone,email=given_email,is_active=active,school_id=null
      where id=provider_id;
    saved_id := provider_id;
  end if;

  return saved_id;
end $$;
revoke all on function public.save_service_provider(uuid,jsonb,uuid[],uuid) from public,anon,authenticated;
grant execute on function public.save_service_provider(uuid,jsonb,uuid[],uuid) to authenticated;

commit;
