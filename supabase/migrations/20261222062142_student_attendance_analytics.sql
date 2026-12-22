-- Read-only, school-scoped attendance aggregation. Existing RLS remains in force.
create or replace function public.student_attendance_analytics(target_school uuid, from_date date, to_date date)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare report jsonb;
begin
  if auth.uid() is null or cyient_private.current_staff_role() is distinct from 'admin' or not coalesce(public.staff_session_ready(), false) then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  if target_school is null or from_date is null or to_date is null or from_date > to_date or to_date - from_date > 366 then
    raise exception 'Select a valid date range of up to one year.' using errcode = '22023';
  end if;
  if not exists(select 1 from public.schools where id = target_school) then
    raise exception 'School not found.' using errcode = '22023';
  end if;
  with marks as materialized (
    select a.class_id, a.student_id, a.attendance_date, a.status
    from public.student_attendance a
    where a.school_id = target_school and a.attendance_date between from_date and to_date
      and a.student_id is not null
  ), roster as materialized (
    select s.id as student_id, s.class_id, s.is_active
    from public.students s where s.school_id = target_school and s.deleted_at is null
  ), per_student as (
    select class_id, student_id,
      count(*) filter(where status = 'present') as present,
      count(*) filter(where status = 'late') as late,
      count(*) filter(where status = 'absent') as absent,
      max(attendance_date) filter(where status in ('present','late')) as last_attended
    from marks group by class_id, student_id
  ), student_keys as (
    select class_id, student_id from roster
    union
    select class_id, student_id from per_student
  ), student_rows as (
    select k.class_id, k.student_id, coalesce(s.full_name,'Unknown student') as name, s.roll_number,
      r.student_id is not null as current_roster, coalesce(r.is_active,false) as active,
      coalesce(p.present,0) as present, coalesce(p.late,0) as late, coalesce(p.absent,0) as absent,
      p.last_attended
    from student_keys k
    left join public.students s on s.id = k.student_id
    left join roster r on r.student_id = k.student_id and r.class_id is not distinct from k.class_id
    left join per_student p on p.student_id = k.student_id and p.class_id is not distinct from k.class_id
  ), class_days as (
    select class_id, count(distinct attendance_date) as recorded_days from marks group by class_id
  ), class_rows as (
    select c.id, c.name, c.grade, c.section, c.is_active and c.deleted_at is null as active,
      coalesce(d.recorded_days,0) as recorded_days
    from public.classes c left join class_days d on d.class_id = c.id
    where c.school_id = target_school or exists(select 1 from marks m where m.class_id = c.id)
    union all
    select null, 'Unassigned', null, null, false, coalesce((select recorded_days from class_days where class_id is null),0)
    where exists(select 1 from student_keys where class_id is null)
  ), monthly as (
    select class_id, to_char(attendance_date,'YYYY-MM') as month,
      count(*) filter(where status='present') as present,
      count(*) filter(where status='late') as late,
      count(*) filter(where status='absent') as absent
    from marks group by class_id, to_char(attendance_date,'YYYY-MM')
  )
  select jsonb_build_object(
    'school', (select jsonb_build_object('id',id,'name',name,'code',code,'active',is_active and deleted_at is null) from public.schools where id=target_school),
    'classes', coalesce((select jsonb_agg(to_jsonb(c) order by c.name,c.id) from class_rows c),'[]'::jsonb),
    'students', coalesce((select jsonb_agg(to_jsonb(s) order by s.name,s.student_id,s.class_id) from student_rows s),'[]'::jsonb),
    'monthly', coalesce((select jsonb_agg(to_jsonb(m) order by m.month,m.class_id) from monthly m),'[]'::jsonb)
  ) into report;
  return report;
end;
$$;
revoke all on function public.student_attendance_analytics(uuid,date,date) from public, anon, authenticated;
grant execute on function public.student_attendance_analytics(uuid,date,date) to authenticated;
