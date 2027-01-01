-- Staging-tested candidate; do not apply to production until reviewed and backed up.
-- Existing can_manage_roster authorizes admin OR an active school's assigned trainer.
-- Cache role and school checks once per statement rather than per student row.
begin;
alter policy students_select_all on public.students using (
  (select cyient_private.current_staff_role()) = 'admin'
  or ((select cyient_private.current_staff_role()) = 'trainer'
      and school_id = (select cyient_private.current_staff_school())
      and (select cyient_private.can_manage_roster(cyient_private.current_staff_school())))
);
commit;
