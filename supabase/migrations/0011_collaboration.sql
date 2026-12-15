-- Comments and private assignment notifications.
begin;
create table public.element_comments (
  id uuid primary key default gen_random_uuid(),
  element_id uuid not null references public.elements(id) on delete cascade,
  author_id uuid not null default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid not null references public.editions(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table public.element_comments enable row level security;
alter table public.notifications enable row level security;
revoke all on public.element_comments, public.notifications from public, anon, authenticated;
grant select,delete on public.element_comments to authenticated;
grant insert(element_id,body) on public.element_comments to authenticated;
grant select on public.notifications to authenticated;
grant update(read_at) on public.notifications to authenticated;
create policy comments_read on public.element_comments for select to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer'])));
create policy comments_insert on public.element_comments for insert to authenticated
  with check ((select stregacontrol_private.has_role(array['admin','organizer','collaborator']))
    and author_id = (select auth.uid()));
create policy comments_delete on public.element_comments for delete to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer'])) or
    (author_id = (select auth.uid()) and (select stregacontrol_private.has_role(array['collaborator']))));
create policy notifications_read on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and
    (select stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer'])));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid()) and
    (select stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer'])))
  with check (user_id = (select auth.uid()));
create function stregacontrol_private.notify_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and new.assigned_to is distinct from auth.uid() and
    (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and
    exists (select 1 from stregacontrol_private.members where user_id = new.assigned_to) then
    insert into public.notifications(user_id,edition_id,message)
      values(new.assigned_to,new.edition_id,case when tg_table_name = 'tasks'
        then 'Attività assegnata' else 'Elemento assegnato' end);
  end if;
  return new;
end $$;
revoke all on function stregacontrol_private.notify_assignment() from public, anon, authenticated;
create trigger elements_notify after insert or update on public.elements
  for each row execute function stregacontrol_private.notify_assignment();
create trigger tasks_notify after insert or update on public.tasks
  for each row execute function stregacontrol_private.notify_assignment();
commit;
