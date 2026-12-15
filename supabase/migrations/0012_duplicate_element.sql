-- Duplicate an element using the caller's normal RLS permissions.
begin;
create function public.duplicate_element(p_id uuid, p_updated_at timestamptz)
returns public.elements language plpgsql security invoker set search_path = '' as $$
declare source public.elements; result public.elements;
begin
  select * into source from public.elements where id = p_id and updated_at = p_updated_at;
  if not found then raise exception 'Element unavailable or changed' using errcode = 'P0002'; end if;
  perform set_config('stregacontrol.operation','duplicate',true);
  insert into public.elements(edition_id,zone_id,category,type,name,notes,x,y,quantity)
    values(source.edition_id,source.zone_id,source.category,source.type,source.name,source.notes,
      least(1,source.x+0.02),least(1,source.y+0.02),source.quantity)
    returning * into result;
  return result;
end $$;
revoke all on function public.duplicate_element(uuid,timestamptz) from public, anon;
grant execute on function public.duplicate_element(uuid,timestamptz) to authenticated;
commit;
