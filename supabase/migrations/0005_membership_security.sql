-- Run in one transaction after setting stregacontrol.admin_user_id to the
-- UUID of a verified, authorized administrator. No automatic trust of signups.
begin;
do $$
begin
  if nullif(current_setting('stregacontrol.admin_user_id', true), '') is null then
    raise exception 'Set stregacontrol.admin_user_id to an authorized user UUID first';
  end if;
  if not exists (
    select 1 from auth.users
    where id = current_setting('stregacontrol.admin_user_id')::uuid
      and email_confirmed_at is not null and not coalesce(is_anonymous, false)
  ) then
    raise exception 'Administrator must be a confirmed non-anonymous user';
  end if;
end $$;

create schema if not exists stregacontrol_private;
revoke all on schema stregacontrol_private from public, anon, authenticated;
grant usage on schema stregacontrol_private to authenticated;

create table if not exists stregacontrol_private.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'organizer', 'collaborator', 'viewer'))
);
revoke all on stregacontrol_private.members from public, anon, authenticated;
alter table stregacontrol_private.members enable row level security;

insert into stregacontrol_private.members(user_id, role)
values (current_setting('stregacontrol.admin_user_id')::uuid, 'admin')
on conflict (user_id) do update set role = excluded.role;

create or replace function stregacontrol_private.has_role(allowed text[])
returns boolean language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from stregacontrol_private.members m
    where m.user_id = (select auth.uid()) and m.role = any(allowed)
  );
$$;
revoke all on function stregacontrol_private.has_role(text[]) from public, anon;
grant execute on function stregacontrol_private.has_role(text[]) to authenticated;

-- Replace only policies on the six application tables.
do $$
declare p record; t text;
begin
  for p in select tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('base_maps','editions','zones','poi','elements','change_log')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
  foreach t in array array['base_maps','editions','zones','poi','elements','change_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create policy member_read on public.%I for select to authenticated using ((select stregacontrol_private.has_role(array[''admin'',''organizer'',''collaborator'',''viewer''])))', t);
    if t <> 'change_log' then
      if t = 'elements' then
        execute format('create policy member_write on public.%I for all to authenticated using ((select stregacontrol_private.has_role(array[''admin'',''organizer'',''collaborator'']))) with check ((select stregacontrol_private.has_role(array[''admin'',''organizer'',''collaborator''])))', t);
      else
        execute format('create policy member_write on public.%I for all to authenticated using ((select stregacontrol_private.has_role(array[''admin'',''organizer'']))) with check ((select stregacontrol_private.has_role(array[''admin'',''organizer''])))', t);
      end if;
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    else
      revoke insert, update, delete, truncate, references, trigger on public.change_log from authenticated;
      grant select on public.change_log to authenticated;
    end if;
  end loop;
end $$;

alter function public.set_updated_at() set search_path = '';

-- Validate future writes without rewriting existing rows.
alter table public.elements add constraint elements_coordinates_range
  check (x between 0 and 1 and y between 0 and 1) not valid;
alter table public.elements add constraint elements_quantity_positive
  check (quantity is null or quantity > 0) not valid;
commit;

-- After verifying existing rows, validate the two constraints separately.
-- Provision additional approved users explicitly in stregacontrol_private.members.
