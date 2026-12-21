-- Fix the accidental correlation to schools.name. The path must come from
-- the outer Storage object row (school UUID / Auth user UUID / filename).
-- Keep the existing private-bucket, authenticated-user and school checks.
begin;
alter policy issue_photo_read on storage.objects
  using (
    bucket_id = 'issue-photos'
    and exists (
      select 1 from public.schools s
      where s.id::text = (storage.foldername(storage.objects.name))[1]
        and cyient_private.can_access_school(s.id)
    )
  );
alter policy issue_photo_upload on storage.objects
  with check (
    bucket_id = 'issue-photos'
    and (storage.foldername(storage.objects.name))[2] = (select auth.uid())::text
    and exists (
      select 1 from public.schools s
      where s.id::text = (storage.foldername(storage.objects.name))[1]
        and cyient_private.can_access_school(s.id)
    )
  );
commit;
