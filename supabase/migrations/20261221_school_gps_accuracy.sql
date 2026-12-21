-- Preserve all existing radius values and the existing 100 m accuracy default.
-- Accuracy is an independent, administrator-managed setting.
begin;
alter table public.schools add column max_gps_accuracy_meters integer not null default 100
  constraint schools_max_gps_accuracy_range check (max_gps_accuracy_meters between 10 and 500);

create or replace function cyient_private.guard_trainer_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare location public.schools%rowtype; earth_distance double precision; day text; actor_role text;
begin
  if auth.uid() is null then return new; end if;
  actor_role := cyient_private.current_staff_role();
  if tg_op = 'UPDATE' then
    if actor_role = 'trainer' then
      if old.check_out_time is not null or new.check_out_time is null then raise exception 'Attendance already closed or checkout missing'; end if;
      -- A trainer may only check out; all original check-in fields stay unchanged.
      if (to_jsonb(new) - 'check_out_time' - 'updated_at') is distinct from (to_jsonb(old) - 'check_out_time' - 'updated_at') then raise exception 'Only checkout can be changed'; end if;
      new.check_out_time := now();
    end if;
    return new;
  end if;
  if new.trainer_id is distinct from cyient_private.current_staff_id() or actor_role not in ('admin','trainer') then raise exception 'Attendance actor mismatch'; end if;
  select * into location from public.schools where id = new.school_id and is_active and deleted_at is null;
  if not found then raise exception 'Active school required'; end if;
  if actor_role = 'trainer' then
    if cyient_private.current_staff_school() is distinct from new.school_id or new.gps_permission_denied or new.is_mock_location or new.mock_location_suspected
      or new.check_in_latitude is null or new.check_in_longitude is null
      or not (new.check_in_latitude between -90 and 90 and new.check_in_longitude between -180 and 180)
      or new.gps_accuracy_meters is null or not (new.gps_accuracy_meters between 0 and location.max_gps_accuracy_meters)
    then raise exception 'A valid location near the assigned school is required'; end if;
    earth_distance := 6371000 * 2 * asin(least(1::double precision, sqrt(greatest(0::double precision,
      power(sin(radians(new.check_in_latitude-location.latitude)/2),2)
      + cos(radians(location.latitude))*cos(radians(new.check_in_latitude))*power(sin(radians(new.check_in_longitude-location.longitude)/2),2)))));
    if earth_distance > location.geofence_radius_meters then raise exception 'Outside school geofence'; end if;
    new.check_in_distance_meters := earth_distance; new.geofence_violation := false;
  end if;
  day := to_char(now() at time zone 'Asia/Kolkata','YYYY-MM-DD');
  if exists(select 1 from public.trainer_attendance a where a.trainer_id = new.trainer_id and a.school_id = new.school_id
             and (a.check_in_time at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date) then
    raise exception 'Already checked in today';
  end if;
  new.check_in_time := now(); new.check_out_time := null; new.status := 'present';
  new.idempotency_key := 'checkin_' || new.trainer_id::text || '_' || new.school_id::text || '_' || day;
  return new;
end $$;
revoke all on function cyient_private.guard_trainer_attendance() from public, anon, authenticated;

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
  insert into public.schools(name,code,city,address,maps_url,latitude,longitude,geofence_radius_meters,max_gps_accuracy_meters,is_active)
  values(trim(school_data->>'name'),trim(school_data->>'code'),nullif(trim(school_data->>'city'),''),nullif(trim(school_data->>'address'),''),
    trim(school_data->>'maps_url'),lat,lng,radius,gps_limit,coalesce((school_data->>'is_active')::boolean,true))
  returning id into new_school_id;
  insert into public.staff_profiles(school_id,role,full_name,phone,email,is_active,user_id)
  values(new_school_id,'trainer',trim(trainer_data->>'full_name'),trim(trainer_data->>'phone'),nullif(given_email,''),true,login_id);
  return new_school_id;
end $$;
revoke all on function public.create_school_with_trainer(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.create_school_with_trainer(jsonb,jsonb) to authenticated;


commit;
