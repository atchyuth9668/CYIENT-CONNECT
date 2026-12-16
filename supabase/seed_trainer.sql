-- Make trainer@gmail.com a STAFF TRAINER
-- Replace __SCHOOL_ID__ with an actual school id from your schools table
-- (get one via: SELECT id, name FROM schools;)

-- Step 1: Create a sample school if you don't have one yet (optional)
insert into schools (name, code, city, address, latitude, longitude, geofence_radius_meters, is_active)
values ('Demo School', 'DEMO01', 'Demo City', '123 Demo St', 12.9716, 77.5946, 100, true)
on conflict (code) do nothing;

-- Step 2: Insert the staff profile as trainer
insert into staff_profiles (user_id, school_id, role, full_name, email, phone, is_active)
values (
  '21d1ad54-f560-44ed-9dca-655d457ee207',
  (select id from schools where code = 'DEMO01' limit 1),
  'trainer',
  'Demo Trainer',
  'trainer@gmail.com',
  null,
  true
)
on conflict (user_id) do update
set role = 'trainer',
    school_id = (select id from schools where code = 'DEMO01' limit 1),
    full_name = 'Demo Trainer',
    email = 'trainer@gmail.com',
    is_active = true;

-- Verify
select sp.id, sp.user_id, sp.school_id, sp.role, sp.full_name, sp.email, sp.is_active
from staff_profiles sp
where sp.user_id = '21d1ad54-f560-44ed-9dca-655d457ee207';
