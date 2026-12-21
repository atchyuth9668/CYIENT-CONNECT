-- Trainers submit reports for their assigned schools; administrators review them.
-- Existing read and approval policies and historical reports remain unchanged.
alter policy issue_reports_insert_own on public.issue_reports
with check (
  (select cyient_private.current_staff_role()) = 'trainer'
  and trainer_id = (select cyient_private.current_staff_id())
  and cyient_private.can_manage_roster(school_id)
  and status = 'reported'
);
