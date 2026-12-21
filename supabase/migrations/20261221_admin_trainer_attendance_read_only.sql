-- Administrators can read attendance across schools but never check in or out.
-- Keep historical rows and the existing SELECT policy unchanged.
alter policy trainer_attendance_insert_own on public.trainer_attendance
with check (
  (select cyient_private.current_staff_role()) = 'trainer'
  and trainer_id = (select cyient_private.current_staff_id())
  and cyient_private.can_manage_roster(school_id)
);

alter policy trainer_attendance_update_admin on public.trainer_attendance
using (
  (select cyient_private.current_staff_role()) = 'trainer'
  and trainer_id = (select cyient_private.current_staff_id())
)
with check (
  (select cyient_private.current_staff_role()) = 'trainer'
  and trainer_id = (select cyient_private.current_staff_id())
  and (select cyient_private.current_staff_school()) = school_id
);
alter policy trainer_attendance_update_admin on public.trainer_attendance
rename to trainer_attendance_checkout_own;
