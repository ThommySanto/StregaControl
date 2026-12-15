-- Organizational data and resource-level permissions.
begin;
alter table public.elements
  add column status text not null default 'da_valutare'
    check (status in ('da_valutare','pianificato','confermato','pronto','completato','annullato')),
  add column assigned_to uuid references auth.users(id) on delete set null;
alter table public.poi
  add column opening_hours text check (opening_hours is null or char_length(opening_hours) <= 500);
alter table public.poi add constraint poi_name_length
  check (char_length(btrim(name)) between 1 and 200 and
    (description is null or char_length(description) <= 5000)) not valid;

drop policy if exists member_write on public.elements;
create policy element_insert on public.elements for insert to authenticated
  with check ((select stregacontrol_private.has_role(array['admin','organizer'])) or
    ((select stregacontrol_private.has_role(array['collaborator'])) and assigned_to = (select auth.uid())));
create policy element_update on public.elements for update to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer'])) or
    ((select stregacontrol_private.has_role(array['collaborator'])) and assigned_to = (select auth.uid())))
  with check ((select stregacontrol_private.has_role(array['admin','organizer'])) or
    ((select stregacontrol_private.has_role(array['collaborator'])) and assigned_to = (select auth.uid())));
create policy element_delete on public.elements for delete to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer'])) or
    ((select stregacontrol_private.has_role(array['collaborator'])) and assigned_to = (select auth.uid())));

create function stregacontrol_private.check_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id or new.edition_id is distinct from old.edition_id or
      new.created_at is distinct from old.created_at then
      raise exception 'Resource identity cannot be changed' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'INSERT' and stregacontrol_private.has_role(array['collaborator']) then
    new.assigned_to := auth.uid();
  end if;
  if tg_op = 'UPDATE' and stregacontrol_private.has_role(array['collaborator']) and
    new.assigned_to is distinct from old.assigned_to then
    raise exception 'Assignment requires organizer' using errcode = '42501';
  end if;
  if new.assigned_to is not null and (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and not exists
    (select 1 from stregacontrol_private.members where user_id = new.assigned_to) then
    raise exception 'Assignee must be a member' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function stregacontrol_private.check_assignment() from public, anon, authenticated;
create trigger elements_assignment before insert or update on public.elements
  for each row execute function stregacontrol_private.check_assignment();

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions(id) on delete cascade,
  zone_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text check (notes is null or char_length(notes) <= 5000),
  assigned_to uuid references auth.users(id) on delete set null,
  due_date date,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (zone_id,edition_id) references public.zones(id,edition_id)
);
alter table public.tasks enable row level security;
revoke all on public.tasks from public, anon, authenticated;
grant select,insert,update,delete on public.tasks to authenticated;
create policy task_read on public.tasks for select to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer'])));
create policy task_manage on public.tasks for all to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer'])))
  with check ((select stregacontrol_private.has_role(array['admin','organizer'])));
create policy task_complete on public.tasks for update to authenticated
  using ((select stregacontrol_private.has_role(array['collaborator'])) and assigned_to = (select auth.uid()))
  with check ((select stregacontrol_private.has_role(array['collaborator'])) and assigned_to = (select auth.uid()));
-- Collaborators may only toggle completion on assigned tasks.
create function stregacontrol_private.check_task_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if stregacontrol_private.has_role(array['collaborator']) and
    (to_jsonb(new) - array['completed','updated_at']) is distinct from
    (to_jsonb(old) - array['completed','updated_at']) then
    raise exception 'Only completion may be changed' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function stregacontrol_private.check_task_update() from public, anon, authenticated;
create trigger tasks_guard before update on public.tasks for each row execute function stregacontrol_private.check_task_update();
create trigger tasks_updated before update on public.tasks for each row execute function public.set_updated_at();
create trigger tasks_audit after insert or update or delete on public.tasks
  for each row execute function stregacontrol_private.log_change();
create trigger tasks_assignment before insert or update on public.tasks
  for each row execute function stregacontrol_private.check_assignment();

create function public.organizational_members()
returns table(user_id uuid, email text)
language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin','organizer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query select m.user_id, u.email::text from stregacontrol_private.members m
    join auth.users u on u.id = m.user_id order by u.email;
end $$;
revoke all on function public.organizational_members() from public, anon;
grant execute on function public.organizational_members() to authenticated;

-- Preserve POI opening hours when copying an edition. New organizational
-- statuses and assignments start at their defaults for the new edition.
create or replace function public.create_edition(p_name text, p_year integer, p_base_map uuid,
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
    insert into public.poi(edition_id,zone_id,name,icon,description,x,y,opening_hours)
      select result,(zone_map->>p.zone_id::text)::uuid,p.name,p.icon,p.description,p.x,p.y,p.opening_hours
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
