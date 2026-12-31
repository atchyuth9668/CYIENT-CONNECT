-- Nullable for existing records and older APKs. No historical assignments are changed.
alter table public.schools add column region text check (region is null or (char_length(region) between 1 and 100 and region=trim(region)));
create index schools_region_idx on public.schools (lower(region));

create or replace function public.create_school_with_trainer(school_data jsonb, trainer_data jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  new_school_id uuid;
  given_email text := lower(trim(coalesce(trainer_data->>'email','')));
  login_id uuid := nullif(trainer_data->>'user_id','')::uuid;
  lat double precision := (school_data->>'latitude')::double precision;
  lng double precision := (school_data->>'longitude')::double precision;
  radius integer := (school_data->>'geofence_radius_meters')::integer;
  gps_limit integer := coalesce((school_data->>'max_gps_accuracy_meters')::integer,100);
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
  if gps_limit not between 10 and 500 then raise exception 'GPS accuracy limit must be between 10 and 500 metres'; end if;
  if coalesce(trim(trainer_data->>'full_name'),'') = '' or coalesce(trim(trainer_data->>'phone'),'') = '' then
    raise exception 'Trainer name and mobile number required';
  end if;
  if given_email<>'' and exists(select 1 from public.staff_profiles p where lower(p.email)=given_email) then
    raise exception 'A staff profile already uses this email. Use the existing trainer or another email.';
  end if;
  insert into public.schools(name,code,city,region,address,maps_url,latitude,longitude,geofence_radius_meters,max_gps_accuracy_meters,is_active)
  values(trim(school_data->>'name'),trim(school_data->>'code'),nullif(trim(school_data->>'city'),''),nullif(regexp_replace(trim(school_data->>'region'),'[[:space:]]+',' ','g'),''),nullif(trim(school_data->>'address'),''),
    trim(school_data->>'maps_url'),lat,lng,radius,gps_limit,coalesce((school_data->>'is_active')::boolean,true))
  returning id into new_school_id;
  insert into public.staff_profiles(school_id,role,full_name,phone,email,is_active,user_id)
  values(new_school_id,'trainer',trim(trainer_data->>'full_name'),trim(trainer_data->>'phone'),nullif(given_email,''),true,login_id);
  return new_school_id;
end $$;
revoke all on function public.create_school_with_trainer(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.create_school_with_trainer(jsonb,jsonb) to authenticated;
