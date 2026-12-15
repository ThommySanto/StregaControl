-- Additive geometry for cable covers and atomic quantity operations.
begin;
alter table public.elements add column end_x double precision, add column end_y double precision;
alter table public.elements add constraint elements_segment_geometry check (
  (end_x is null and end_y is null and type <> 'passacavi') or
  (category = 'elettrico' and type = 'passacavi' and end_x is not null and end_y is not null
   and end_x between 0 and 1 and end_y between 0 and 1 and (x <> end_x or y <> end_y))
);

create function public.split_material(p_id uuid, p_updated_at timestamptz, p_quantity integer,
  p_x double precision, p_y double precision, p_zone uuid)
returns public.elements language plpgsql security invoker set search_path = '' as $$
declare src public.elements; result public.elements;
begin
  select * into src from public.elements where id=p_id and updated_at=p_updated_at for update;
  if not found then raise exception 'Elemento non disponibile o modificato' using errcode='P0002'; end if;
  if src.type='passacavi' or p_quantity is null or p_quantity < 1 or p_quantity >= coalesce(src.quantity,1)
    or p_x is null or p_y is null or p_x not between 0 and 1 or p_y not between 0 and 1 then
    raise exception 'Divisione non valida' using errcode='22023';
  end if;
  update public.elements set quantity=src.quantity-p_quantity where id=src.id;
  if not found then raise exception 'Accesso negato' using errcode='42501'; end if;
  perform set_config('stregacontrol.operation','duplicate',true);
  insert into public.elements(edition_id,zone_id,category,type,name,notes,x,y,quantity,status,assigned_to)
    values(src.edition_id,p_zone,src.category,src.type,src.name,src.notes,p_x,p_y,p_quantity,src.status,src.assigned_to)
    returning * into result;
  return result;
end $$;

create function public.merge_material(p_target uuid, p_target_updated timestamptz,
  p_source uuid, p_source_updated timestamptz)
returns public.elements language plpgsql security invoker set search_path = '' as $$
declare a public.elements; b public.elements; result public.elements;
begin
  if p_target=p_source then raise exception 'Elementi identici' using errcode='22023'; end if;
  -- Stable lock order avoids deadlocks between opposite merge requests.
  perform id from public.elements where id in (p_target,p_source) order by id for update;
  select * into a from public.elements where id=p_target and updated_at=p_target_updated;
  if not found then raise exception 'Destinazione modificata' using errcode='P0002'; end if;
  select * into b from public.elements where id=p_source and updated_at=p_source_updated;
  if not found then raise exception 'Origine modificata' using errcode='P0002'; end if;
  if a.edition_id<>b.edition_id or a.type='passacavi' or
    (a.category,a.type,a.name,a.notes,a.status,a.assigned_to) is distinct from
    (b.category,b.type,b.name,b.notes,b.status,b.assigned_to) or
    coalesce(a.quantity,1)::bigint+coalesce(b.quantity,1)::bigint > 100000 then
    raise exception 'Elementi incompatibili' using errcode='22023';
  end if;
  if exists(select 1 from public.element_comments where element_id=b.id) then
    raise exception 'Il gruppo origine contiene commenti da conservare' using errcode='22023';
  end if;
  update public.elements set quantity=coalesce(a.quantity,1)+coalesce(b.quantity,1)
    where id=a.id returning * into result;
  if not found then raise exception 'Accesso negato' using errcode='42501'; end if;
  delete from public.elements where id=b.id;
  if not found then raise exception 'Accesso negato' using errcode='42501'; end if;
  return result;
end $$;
revoke all on function public.split_material(uuid,timestamptz,integer,double precision,double precision,uuid),
  public.merge_material(uuid,timestamptz,uuid,timestamptz) from public, anon;
grant execute on function public.split_material(uuid,timestamptz,integer,double precision,double precision,uuid),
  public.merge_material(uuid,timestamptz,uuid,timestamptz) to authenticated;

create or replace function public.duplicate_element(p_id uuid, p_updated_at timestamptz)
returns public.elements language plpgsql security invoker set search_path = '' as $$
declare src public.elements; result public.elements; dx double precision; dy double precision;
begin
  select * into src from public.elements where id=p_id and updated_at=p_updated_at;
  if not found then raise exception 'Elemento non disponibile' using errcode='P0002'; end if;
  dx := case when greatest(src.x,coalesce(src.end_x,src.x)) <= 0.98 then 0.02 else -0.02 end;
  dy := case when greatest(src.y,coalesce(src.end_y,src.y)) <= 0.98 then 0.02 else -0.02 end;
  perform set_config('stregacontrol.operation','duplicate',true);
  insert into public.elements(edition_id,zone_id,category,type,name,notes,x,y,quantity,end_x,end_y,status,assigned_to)
    values(src.edition_id,src.zone_id,src.category,src.type,src.name,src.notes,
      greatest(0,least(1,src.x+dx)),greatest(0,least(1,src.y+dy)),src.quantity,
      case when src.end_x is not null then greatest(0,least(1,src.end_x+dx)) end,
      case when src.end_y is not null then greatest(0,least(1,src.end_y+dy)) end,src.status,src.assigned_to)
    returning * into result;
  return result;
end $$;

-- Preserve segment geometry when an edition is copied.
create or replace function public.create_edition(p_name text, p_year integer, p_base_map uuid,
  p_source uuid default null, p_categories text[] default array[]::text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid; source_map uuid; z record; new_zone uuid; zone_map jsonb := '{}'::jsonb;
begin
  if not stregacontrol_private.has_role(array['admin','organizer']) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 200 or
    p_year is null or p_year not between 1900 and 9999 or p_categories is null or
    not p_categories <@ array['audio','luci','elettrico','allestimento'] then
    raise exception 'Invalid edition' using errcode='22023';
  end if;
  if p_source is not null then
    select base_map_id into source_map from public.editions where id=p_source;
    if source_map is null then raise exception 'Source not found' using errcode='22023'; end if;
    perform set_config('stregacontrol.operation','duplicate',true);
  else source_map := p_base_map; end if;
  insert into public.editions(name,year,base_map_id) values(btrim(p_name),p_year,source_map) returning id into result;
  if p_source is not null then
    for z in select * from public.zones where edition_id=p_source loop
      insert into public.zones(edition_id,name,center_x,center_y,zoom_level)
        values(result,z.name,z.center_x,z.center_y,z.zoom_level) returning id into new_zone;
      zone_map := zone_map || jsonb_build_object(z.id::text,new_zone::text);
    end loop;
    insert into public.poi(edition_id,zone_id,name,icon,description,x,y,opening_hours)
      select result,(zone_map->>p.zone_id::text)::uuid,p.name,p.icon,p.description,p.x,p.y,p.opening_hours
      from public.poi p where p.edition_id=p_source;
    insert into public.elements(edition_id,zone_id,category,type,name,notes,x,y,quantity,end_x,end_y)
      select result,(zone_map->>e.zone_id::text)::uuid,e.category,e.type,e.name,e.notes,e.x,e.y,e.quantity,e.end_x,e.end_y
      from public.elements e where e.edition_id=p_source and e.category=any(p_categories);
  end if;
  return result;
end $$;
commit;
