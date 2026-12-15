-- Additive migration. Existing editions keep their original map and coordinates.
begin;
alter table public.editions add column if not exists gps_enabled boolean not null default false;

-- Clients must use the creation RPC to enable GPS on a new edition.
create function stregacontrol_private.guard_gps_enabled()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated','anon') and
    ((tg_op = 'INSERT' and new.gps_enabled) or
     (tg_op = 'UPDATE' and new.gps_enabled is distinct from old.gps_enabled)) then
    raise exception 'GPS mode is set during creation' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_gps_enabled before insert or update on public.editions
  for each row execute function stregacontrol_private.guard_gps_enabled();

create table if not exists public.map_calibrations (
  edition_id uuid primary key references public.editions(id) on delete cascade,
  points jsonb not null check (jsonb_typeof(points) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.map_calibrations enable row level security;
revoke all on public.map_calibrations from public, anon, authenticated;
grant select on public.map_calibrations to authenticated;
create policy calibration_read on public.map_calibrations for select to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer'])));

create function public.save_map_calibration(p_edition uuid, p_points jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare p jsonb; fits integer := 0; checks integer := 0;
begin
  if not stregacontrol_private.has_role(array['admin']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.editions where id = p_edition and gps_enabled) then
    raise exception 'GPS edition required' using errcode = '22023';
  end if;
  if p_points is null or jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) > 100 then
    raise exception 'Invalid points' using errcode = '22023';
  end if;
  for p in select value from jsonb_array_elements(p_points) loop
    if jsonb_typeof(p) <> 'object' or
      jsonb_typeof(p->'x') is distinct from 'number' or jsonb_typeof(p->'y') is distinct from 'number' or
      jsonb_typeof(p->'lat') is distinct from 'number' or jsonb_typeof(p->'lon') is distinct from 'number' or
      (p->>'x')::numeric not between 0 and 1 or (p->>'y')::numeric not between 0 and 1 or
      (p->>'lat')::numeric not between -85 and 85 or (p->>'lon')::numeric not between -180 and 180 or
      coalesce(p->>'kind','') not in ('fit','check') or
      jsonb_typeof(p->'label') is distinct from 'string' or char_length(p->>'label') > 120 then
      raise exception 'Invalid point' using errcode = '22023';
    end if;
    if p->>'kind' = 'fit' then fits := fits + 1; else checks := checks + 1; end if;
  end loop;
  if fits < 3 or checks < 2 then raise exception 'Insufficient points' using errcode = '22023'; end if;
  insert into public.map_calibrations(edition_id, points) values(p_edition,p_points)
    on conflict (edition_id) do update set points = excluded.points, updated_at = now();
end $$;
revoke all on function public.save_map_calibration(uuid,jsonb) from public, anon;
grant execute on function public.save_map_calibration(uuid,jsonb) to authenticated;

create function public.create_gps_edition(p_name text, p_year integer, p_base_map uuid,
  p_source uuid default null, p_categories text[] default array[]::text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid;
begin
  if not stregacontrol_private.has_role(array['admin','organizer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  result := public.create_edition(p_name,p_year,p_base_map,p_source,p_categories);
  update public.editions set gps_enabled = true where id = result;
  return result;
end $$;
revoke all on function public.create_gps_edition(text,integer,uuid,uuid,text[]) from public, anon;
grant execute on function public.create_gps_edition(text,integer,uuid,uuid,text[]) to authenticated;
commit;
