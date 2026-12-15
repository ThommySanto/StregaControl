-- Apply after 0005 in a test environment first. No cartographic data is changed.
begin;

-- Cartographic bases are maintained through reviewed migrations only.
drop policy if exists member_write on public.base_maps;
revoke insert, update, delete, truncate, references, trigger on public.base_maps from authenticated;

-- The client may inspect only its own current role.
create or replace function public.current_member_role()
returns text language sql stable security definer
set search_path = ''
as $$
  select m.role from stregacontrol_private.members m
  where m.user_id = (select auth.uid());
$$;
revoke all on function public.current_member_role() from public, anon;
grant execute on function public.current_member_role() to authenticated;

-- New writes must reference a zone belonging to the same edition.
-- NOT VALID preserves existing rows until they have been reviewed.
alter table public.zones add constraint zones_id_edition_unique unique (id, edition_id);
alter table public.elements add constraint elements_zone_edition_fk
  foreign key (zone_id, edition_id) references public.zones(id, edition_id) not valid;
alter table public.poi add constraint poi_zone_edition_fk
  foreign key (zone_id, edition_id) references public.zones(id, edition_id) not valid;
alter table public.poi add constraint poi_coordinates_range
  check (x between 0 and 1 and y between 0 and 1) not valid;
alter table public.zones add constraint zones_view_valid
  check (center_x between 0 and 1 and center_y between 0 and 1 and zoom_level between 1 and 12) not valid;
alter table public.elements add constraint elements_text_length
  check (char_length(btrim(name)) between 1 and 200 and char_length(type) between 1 and 100
    and (notes is null or char_length(notes) <= 5000)) not valid;

commit;
