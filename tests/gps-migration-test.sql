-- Run only against an empty, disposable PostgreSQL database using psql.
create role anon;
create role authenticated;
create schema stregacontrol_private;
create table public.base_maps (id uuid primary key);
create table public.editions (id uuid primary key default gen_random_uuid(), name text, year integer, base_map_id uuid references public.base_maps);
create function stregacontrol_private.has_role(allowed text[]) returns boolean language sql stable as $$
  select coalesce(current_setting('test.member_role', true) = any(allowed), false)
$$;
create function public.create_edition(p_name text, p_year integer, p_base_map uuid, p_source uuid, p_categories text[])
returns uuid language plpgsql as $$
declare result uuid;
begin
  insert into public.editions(name,year,base_map_id) values(p_name,p_year,p_base_map) returning id into result;
  return result;
end $$;
insert into public.base_maps values ('00000000-0000-0000-0000-000000000001');
\ir ../supabase/migrations/0017_gps_model.sql
set role authenticated;
select set_config('test.member_role','viewer',false);
do $$
begin
  begin
    perform public.create_gps_edition('test',2099,'00000000-0000-0000-0000-000000000001',null,array[]::text[]);
    raise exception 'Viewer should not create';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_map_calibration('00000000-0000-0000-0000-000000000001','[]');
    raise exception 'Viewer should not calibrate';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('test.member_role','organizer',false);
select public.create_gps_edition('test',2099,'00000000-0000-0000-0000-000000000001',null,array[]::text[]);
reset role;
do $$
begin
  if not exists(select 1 from public.editions where name='test' and gps_enabled) then
    raise exception 'GPS edition flag missing';
  end if;
  if has_table_privilege('anon','public.map_calibrations','SELECT') then raise exception 'Anonymous read allowed'; end if;
end $$;
