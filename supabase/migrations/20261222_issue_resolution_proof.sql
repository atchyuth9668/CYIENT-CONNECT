-- Resolution proof is mandatory and verified against private Storage objects.
begin;
update storage.buckets
  set allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf']
  where id='issue-photos';
create or replace function cyient_private.transition_issue(issue_id uuid, next_status text, rejection text default null, resolution_photos text[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare item public.issue_reports%rowtype; actor uuid; actor_role text; allowed_role text; expected text; history_action text; proof_prefix text;
begin
  actor := cyient_private.current_staff_id(); actor_role := cyient_private.current_staff_role();
  select * into item from public.issue_reports where id = issue_id and deleted_at is null for update;
  if not found or actor is null or not cyient_private.can_access_school(item.school_id) then raise exception 'Issue not available'; end if;
  case item.status
    when 'reported' then expected := 'inspected'; allowed_role := 'service_provider';
    when 'inspected' then expected := 'resolved'; allowed_role := 'service_provider';
    when 'resolved' then expected := 'pending_teacher_approval'; allowed_role := 'service_provider';
    when 'pending_teacher_approval' then expected := 'pending_admin_approval'; allowed_role := 'trainer';
    when 'pending_admin_approval' then expected := 'approved'; allowed_role := 'admin';
    else raise exception 'Issue is closed';
  end case;
  if actor_role is distinct from allowed_role and actor_role is distinct from 'admin' then raise exception 'Not authorized for this approval stage'; end if;
  if next_status is distinct from expected and next_status is distinct from 'rejected' then raise exception 'Invalid status transition'; end if;
  if next_status = 'rejected' and coalesce(trim(rejection),'') = '' then raise exception 'Rejection reason required'; end if;
  if next_status = 'resolved' then
    if coalesce(cardinality(resolution_photos),0) not between 1 and 5
      or coalesce(array_ndims(resolution_photos),0) <> 1 then
      raise exception 'Attach at least one and up to five photos or PDFs as resolution proof';
    end if;
    proof_prefix := item.school_id::text || '/' || (select auth.uid())::text || '/resolution/' || item.id::text || '/';
    if (select count(distinct p.path) from unnest(resolution_photos) p(path)) <> cardinality(resolution_photos)
      or exists (
        select 1 from unnest(resolution_photos) p(path)
        where p.path is null or left(p.path,length(proof_prefix)) is distinct from proof_prefix
          or substring(p.path from length(proof_prefix)+1) !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp|pdf)$'
          or not exists(
            select 1 from storage.objects o
            where o.bucket_id='issue-photos' and o.name=p.path and o.owner_id=(select auth.uid())::text
              and o.metadata->>'mimetype'=case
                  when right(p.path,4)='.jpg' then 'image/jpeg'
                  when right(p.path,4)='.png' then 'image/png'
                  when right(p.path,5)='.webp' then 'image/webp'
                  when right(p.path,4)='.pdf' then 'application/pdf' end
              and case when jsonb_typeof(o.metadata->'size')='number'
                then (o.metadata->>'size')::numeric between 1 and 5242880 else false end
          )
      ) then raise exception 'Resolution proof must be uploaded for this issue by the resolving account. Attach valid photos or PDFs'; end if;
  elsif coalesce(cardinality(resolution_photos),0)>0 then
    raise exception 'Resolution proof can only be attached when resolving an issue';
  end if;
  history_action := case when next_status in ('inspected','resolved','rejected') then next_status when next_status = 'pending_teacher_approval' then 'submitted' else 'approved' end;
  update public.issue_reports set status = next_status, rejection_reason = case when next_status = 'rejected' then trim(rejection) else null end,
    current_approval_stage = case next_status when 'inspected' then 'service_provider' when 'resolved' then 'service_provider' when 'pending_teacher_approval' then 'teacher' when 'pending_admin_approval' then 'admin' else null end,
    service_provider_id = case when actor_role = 'service_provider' then actor else item.service_provider_id end,
    after_photo_urls = case when next_status = 'resolved' then resolution_photos else item.after_photo_urls end
    where id = issue_id;
  insert into public.issue_approval_history(issue_report_id,actor_id,actor_role,action,rejection_reason)
    values(issue_id,actor,actor_role,history_action,case when next_status = 'rejected' then trim(rejection) else null end);
end $$;
revoke all on function cyient_private.transition_issue(uuid,text,text,text[]) from public, anon, authenticated;
grant execute on function cyient_private.transition_issue(uuid,text,text,text[]) to authenticated;

commit;
