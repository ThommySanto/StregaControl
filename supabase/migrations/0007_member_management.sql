-- Apply after 0006. Membership mutations are serialized and audited.
begin;
create table stregacontrol_private.member_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  target_id uuid not null,
  action text not null,
  old_role text,
  new_role text,
  created_at timestamptz not null default now()
);
create table stregacontrol_private.member_invites (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_role text not null check (requested_role in ('admin','organizer','collaborator','viewer')),
  invited_at timestamptz not null default now()
);
alter table stregacontrol_private.member_audit enable row level security;
alter table stregacontrol_private.member_invites enable row level security;
revoke all on stregacontrol_private.member_audit, stregacontrol_private.member_invites
  from public, anon, authenticated;

create function public.admin_list_members()
returns table(user_id uuid, email text, role text, status text)
language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.email::text, m.role, 'active'::text
    from stregacontrol_private.members m join auth.users u on u.id = m.user_id
    union all
    select i.user_id, u.email::text, i.requested_role,
      case when u.email_confirmed_at is null then 'pending' else 'awaiting_activation' end
    from stregacontrol_private.member_invites i join auth.users u on u.id = i.user_id
    where not exists (select 1 from stregacontrol_private.members m where m.user_id = i.user_id);
end $$;

create function public.admin_change_member(target uuid, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare previous text;
begin
  perform pg_catalog.pg_advisory_xact_lock(735104281);
  if not stregacontrol_private.has_role(array['admin']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if new_role is not null and new_role not in ('admin','organizer','collaborator','viewer') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  select role into previous from stregacontrol_private.members where user_id = target;
  if previous = 'admin' and new_role is distinct from 'admin' and
    (select count(*) from stregacontrol_private.members where role = 'admin') <= 1 then
    raise exception 'At least one administrator is required' using errcode = '23514';
  end if;
  if new_role is null then
    if previous is null and not exists
      (select 1 from stregacontrol_private.member_invites where user_id = target) then
      raise exception 'Member not found' using errcode = '22023';
    end if;
    delete from stregacontrol_private.members where user_id = target;
    delete from stregacontrol_private.member_invites where user_id = target;
  else
    if not exists (select 1 from auth.users where id = target and email_confirmed_at is not null
      and not coalesce(is_anonymous, false)) then
      raise exception 'Confirmed account required' using errcode = '22023';
    end if;
    insert into stregacontrol_private.members(user_id, role) values (target, new_role)
      on conflict (user_id) do update set role = excluded.role;
    delete from stregacontrol_private.member_invites where user_id = target;
  end if;
  insert into stregacontrol_private.member_audit(actor_id,target_id,action,old_role,new_role)
    values (auth.uid(),target,case when new_role is null then 'revoke' else 'set_role' end,previous,new_role);
end $$;

-- Exact email lookup only. No account directory is exposed to the client.
create function public.admin_add_existing(member_email text, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(735104281);
  if not stregacontrol_private.has_role(array['admin']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if new_role is null or new_role not in ('admin','organizer','collaborator','viewer') then
    raise exception 'Invalid role' using errcode = '22023';
  end if;
  select id into target from auth.users where lower(email) = lower(btrim(member_email))
    and email_confirmed_at is not null and not coalesce(is_anonymous, false);
  if target is null then raise exception 'Confirmed account not found' using errcode = '22023'; end if;
  if exists (select 1 from stregacontrol_private.members where user_id = target) then
    raise exception 'Already a member' using errcode = '23505';
  end if;
  perform public.admin_change_member(target, new_role);
end $$;

create function public.admin_record_invite(target uuid, new_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(735104281);
  if not stregacontrol_private.has_role(array['admin']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if new_role is null or new_role not in ('admin','organizer','collaborator','viewer') or
    not exists (select 1 from auth.users where id = target and not coalesce(is_anonymous, false)) or
    exists (select 1 from stregacontrol_private.members where user_id = target) then
    raise exception 'Invalid invitation' using errcode = '22023';
  end if;
  insert into stregacontrol_private.member_invites(user_id,requested_role) values(target,new_role);
  insert into stregacontrol_private.member_audit(actor_id,target_id,action,new_role)
    values(auth.uid(),target,'invite',new_role);
end $$;

create function public.admin_member_history()
returns table(actor_id uuid, target_id uuid, action text, old_role text, new_role text, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query select a.actor_id,a.target_id,a.action,a.old_role,a.new_role,a.created_at
    from stregacontrol_private.member_audit a order by a.created_at desc, a.id desc limit 200;
end $$;

revoke all on function public.admin_list_members(), public.admin_change_member(uuid,text),
  public.admin_add_existing(text,text), public.admin_record_invite(uuid,text), public.admin_member_history()
  from public, anon;
grant execute on function public.admin_list_members(), public.admin_change_member(uuid,text),
  public.admin_add_existing(text,text), public.admin_record_invite(uuid,text), public.admin_member_history()
  to authenticated;
commit;
