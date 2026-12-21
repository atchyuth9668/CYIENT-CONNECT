-- Atomically create a school and its first trainer under the existing admin-only RLS policies.
begin;
create or replace function public.create_school_with_trainer(school_data jsonb, trainer_data jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  new_school_id uuid;
  lat double precision := (school_data->>'latitude')::double precision;
  lng double precision := (school_data->>'longitude')::double precision;
  radius integer := (school_data->>'geofence_radius_meters')::integer;
begin
  if (select cyient_private.current_staff_role()) is distinct from 'admin' then
    raise exception 'Administrator access required';
  end if;
  if coalesce(trim(school_data->>'name'),'') = '' or coalesce(trim(school_data->>'code'),'') = ''
     or coalesce(trim(school_data->>'maps_url'),'') = ''
     or lat is null or lng is null or not (lat between -90 and 90 and lng between -180 and 180)
     or radius is null or radius < 10 then
    raise exception 'Valid school name, code, map location and geofence required';
  end if;
  if coalesce(trim(trainer_data->>'full_name'),'') = '' or coalesce(trim(trainer_data->>'phone'),'') = '' then
    raise exception 'Trainer name and mobile number required';
  end if;
  insert into public.schools(name,code,city,address,maps_url,latitude,longitude,geofence_radius_meters,is_active)
  values(trim(school_data->>'name'),trim(school_data->>'code'),nullif(trim(school_data->>'city'),''),nullif(trim(school_data->>'address'),''),
    trim(school_data->>'maps_url'),lat,lng,radius,coalesce((school_data->>'is_active')::boolean,true))
  returning id into new_school_id;
  insert into public.staff_profiles(school_id,role,full_name,phone,email,is_active)
  values(new_school_id,'trainer',trim(trainer_data->>'full_name'),trim(trainer_data->>'phone'),nullif(trim(trainer_data->>'email'),''),true);
  return new_school_id;
end $$;
revoke all on function public.create_school_with_trainer(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.create_school_with_trainer(jsonb,jsonb) to authenticated;
commit;
