-- Personal details are never included in directory queries.
create table cyient_private.staff_personal_details (
 staff_id uuid primary key references public.staff_profiles(id) on delete cascade,
 date_of_birth date,
 address text,
 constraint staff_address_size check (char_length(address)<=1000)
);
alter table cyient_private.staff_personal_details enable row level security;
revoke all on cyient_private.staff_personal_details from public, anon, authenticated;
create function cyient_private.my_personal_details() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not cyient_private.staff_session_ready() then raise exception 'Access denied' using errcode='42501'; end if;
 select jsonb_build_object('date_of_birth',d.date_of_birth,'address',d.address)
 into result from public.staff_profiles p left join cyient_private.staff_personal_details d on d.staff_id=p.id
 where p.user_id=auth.uid() and p.is_active and p.deleted_at is null;
 if result is null then raise exception 'Access denied' using errcode='42501'; end if;
 return result;
end $$;
create function cyient_private.save_my_personal_details(p_name text,p_phone text,p_birth date,p_address text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 if not cyient_private.staff_session_ready() then raise exception 'Access denied' using errcode='42501'; end if;
 if p_name is null or char_length(btrim(p_name)) not between 1 and 150 or p_name ~ '[[:cntrl:]]'
 or char_length(p_phone)>25 or p_phone ~ '[^0-9+(). -]'
 or char_length(p_address)>1000 or p_birth<date '1900-01-01'
 or p_birth>(now() at time zone 'Asia/Kolkata')::date then
 raise exception 'Invalid profile details' using errcode='22023'; end if;
 update public.staff_profiles set full_name=btrim(p_name),phone=nullif(btrim(p_phone),'')
 where user_id=auth.uid() and is_active and deleted_at is null returning id into owner_id;
 if owner_id is null then raise exception 'Access denied' using errcode='42501'; end if;
 insert into cyient_private.staff_personal_details(staff_id,date_of_birth,address)
 values(owner_id,p_birth,nullif(btrim(p_address),''))
 on conflict(staff_id) do update set date_of_birth=excluded.date_of_birth,address=excluded.address;
 return jsonb_build_object('date_of_birth',p_birth,'address',nullif(btrim(p_address),''));
end $$;
create function public.my_personal_details() returns jsonb language sql stable set search_path='' as $$
 select cyient_private.my_personal_details()
$$;
create function public.save_my_personal_details(p_name text,p_phone text,p_birth date,p_address text) returns jsonb
language sql set search_path='' as $$
 select cyient_private.save_my_personal_details(p_name,p_phone,p_birth,p_address)
$$;
revoke all on function cyient_private.my_personal_details(),cyient_private.save_my_personal_details(text,text,date,text),public.my_personal_details(),public.save_my_personal_details(text,text,date,text) from public,anon,authenticated;
grant execute on function cyient_private.my_personal_details(),cyient_private.save_my_personal_details(text,text,date,text),public.my_personal_details(),public.save_my_personal_details(text,text,date,text) to authenticated;
