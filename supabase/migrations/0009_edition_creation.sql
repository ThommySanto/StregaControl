-- Atomic creation and duplication. Existing editions and map coordinates remain unchanged.
begin;
create function public.create_edition(p_name text, p_year integer, p_base_map uuid,
  p_source uuid default null, p_categories text[] default array[]::text[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  result uuid;
  source_map uuid;
  z record;
  new_zone uuid;
  zone_map jsonb := '{}'::jsonb;
begin
  if not stregacontrol_private.has_role(array['admin','organizer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 200 or
    p_year is null or p_year not between 1900 and 9999 or
    p_categories is null or not p_categories <@ array['audio','luci','elettrico','allestimento'] then
    raise exception 'Invalid edition' using errcode = '22023';
  end if;
  if p_source is not null then
    select base_map_id into source_map from public.editions where id = p_source;
    if source_map is null then raise exception 'Source not found' using errcode = '22023'; end if;
  else
    source_map := p_base_map;
  end if;
  if p_source is not null then perform set_config('stregacontrol.operation','duplicate',true); end if;
  insert into public.editions(name,year,base_map_id) values(btrim(p_name),p_year,source_map)
    returning id into result;
  if p_source is not null then
    for z in select * from public.zones where edition_id = p_source loop
      insert into public.zones(edition_id,name,center_x,center_y,zoom_level)
        values(result,z.name,z.center_x,z.center_y,z.zoom_level) returning id into new_zone;
      zone_map := zone_map || jsonb_build_object(z.id::text,new_zone::text);
    end loop;
    insert into public.poi(edition_id,zone_id,name,icon,description,x,y)
      select result,(zone_map->>p.zone_id::text)::uuid,p.name,p.icon,p.description,p.x,p.y
      from public.poi p where p.edition_id = p_source;
    insert into public.elements(edition_id,zone_id,category,type,name,notes,x,y,quantity)
      select result,(zone_map->>e.zone_id::text)::uuid,e.category,e.type,e.name,e.notes,e.x,e.y,e.quantity
      from public.elements e where e.edition_id = p_source and e.category = any(p_categories);
  end if;
  return result;
end $$;
revoke all on function public.create_edition(text,integer,uuid,uuid,text[]) from public, anon;
grant execute on function public.create_edition(text,integer,uuid,uuid,text[]) to authenticated;
commit;
