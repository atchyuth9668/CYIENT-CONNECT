create or replace function cyient_private.save_oversight(target uuid,role_name text,school_ids uuid[],active boolean,new_name text default null,new_email text default null,new_user uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid; n integer; region_count integer;
begin
 if (select cyient_private.current_staff_role()) is distinct from 'admin' then raise exception 'Administrator access required';end if;
 if role_name not in ('school_coordinator','regional_manager') or active is null or coalesce(cardinality(school_ids),0) not between 1 and 200 or (role_name='school_coordinator' and cardinality(school_ids)<>1) then raise exception 'Choose a valid role and school scope';end if;
 select count(*) into n from public.schools s where s.id=any(school_ids) and s.is_active and s.deleted_at is null;
 if n<>cardinality(school_ids) then raise exception 'Select distinct active schools';end if;
 select count(distinct lower(trim(s.region))) into region_count from public.schools s where s.id=any(school_ids) and nullif(trim(s.region),'') is not null;
 if region_count<>1 or exists(select 1 from public.schools s where s.id=any(school_ids) and nullif(trim(s.region),'') is null) then raise exception 'Choose active schools in a single assigned region';end if;
 if target is null then
  if new_user is null or length(trim(coalesce(new_name,''))) not between 1 and 150 or coalesce(new_email,'') !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Account details required';end if;
  if exists(select 1 from public.staff_profiles where lower(email)=lower(new_email)) then raise exception 'Email already in use';end if;
  insert into public.staff_profiles(user_id,school_id,role,full_name,email,is_active) values(new_user,null,role_name,trim(new_name),lower(trim(new_email)),active) returning id into result;
 else
  update public.staff_profiles set role=role_name,is_active=active,updated_at=now() where id=target and role in ('school_coordinator','regional_manager') and deleted_at is null returning id into result;
  if result is null then raise exception 'Oversight account not found';end if;
 end if;
 delete from public.oversight_school_assignments where staff_id=result;
 insert into public.oversight_school_assignments(staff_id,school_id) select result,unnest(school_ids);
 return result;
end$$;
