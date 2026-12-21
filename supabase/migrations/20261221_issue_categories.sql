-- All previously supported values remain valid; add Kits and System Issues.
-- Keep the existing equipment/other storage codes for compatibility.
alter table public.issue_reports
  add constraint issue_reports_category_allowed
  check (category in ('kits', 'system_issues', 'equipment', 'infrastructure', 'safety', 'other'));
