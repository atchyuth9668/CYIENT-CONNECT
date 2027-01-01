-- Revert only this SELECT policy to its verified pre-change expression.
begin;
alter policy students_select_all on public.students using (cyient_private.can_manage_roster(school_id));
commit;
