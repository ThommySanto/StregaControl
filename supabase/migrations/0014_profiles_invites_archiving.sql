-- Profili pubblicabili senza email, attivazione degli inviti e archivio reversibile.
begin;

create table stregacontrol_private.member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 2 and 32
    and nickname ~ '^[[:alnum:] _-]+$'),
  updated_at timestamptz not null default now()
);
create unique index member_profiles_nickname_unique
  on stregacontrol_private.member_profiles (lower(nickname));
alter table stregacontrol_private.member_profiles enable row level security;
revoke all on stregacontrol_private.member_profiles from public, anon, authenticated;

create function public.my_nickname()
returns text language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return (select nickname from stregacontrol_private.member_profiles where user_id=auth.uid());
end $$;

create function public.set_my_nickname(p_nickname text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_nickname is null or char_length(btrim(p_nickname)) not between 2 and 32 or
     btrim(p_nickname) !~ '^[[:alnum:] _-]+$' then
    raise exception 'Invalid nickname' using errcode = '22023';
  end if;
  insert into stregacontrol_private.member_profiles(user_id,nickname)
    values(auth.uid(),btrim(p_nickname))
    on conflict(user_id) do update set nickname=excluded.nickname,updated_at=now();
end $$;

create function public.member_display_names()
returns table(user_id uuid, nickname text)
language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin','organizer','collaborator','viewer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  return query select m.user_id,p.nickname from stregacontrol_private.members m
    left join stregacontrol_private.member_profiles p on p.user_id=m.user_id;
end $$;

-- Solo il destinatario autenticato e confermato puo attivare il ruolo gia deciso dall'admin.
create function public.activate_my_invite()
returns boolean language plpgsql security definer set search_path = '' as $$
declare requested text; recipient uuid := auth.uid();
begin
  if recipient is null then raise exception 'Access denied' using errcode='42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(735104281);
  if exists(select 1 from stregacontrol_private.members where user_id=recipient) then return true; end if;
  if not exists(select 1 from auth.users where id=recipient and email_confirmed_at is not null
      and not coalesce(is_anonymous,false)) then return false; end if;
  select requested_role into requested from stregacontrol_private.member_invites
    where user_id=recipient and invited_at > now() - interval '7 days';
  if requested is null then return false; end if;
  insert into stregacontrol_private.members(user_id,role) values(recipient,requested);
  delete from stregacontrol_private.member_invites where user_id=recipient;
  insert into stregacontrol_private.member_audit(actor_id,target_id,action,new_role)
    values(recipient,recipient,'activate_invite',requested);
  return true;
end $$;

alter table public.editions add column archived_at timestamptz;
create function public.set_edition_archived(p_id uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin','organizer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if p_archived is null then raise exception 'Invalid state' using errcode='22023'; end if;
  update public.editions set archived_at=case when p_archived then now() else null end
    where id=p_id;
  if not found then raise exception 'Edition not found' using errcode='22023'; end if;
end $$;

-- Le vecchie basi restano disponibili per la consultazione delle edizioni esistenti.
create function stregacontrol_private.require_current_map()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.base_map_id <> '9de2afd3-84d7-4ffd-83fb-f172b584a4d0'::uuid then
    raise exception 'Usare la base cartografica corrente' using errcode='22023';
  end if;
  return new;
end $$;
create trigger current_map_for_new_editions before insert on public.editions
  for each row execute function stregacontrol_private.require_current_map();

revoke all on function public.my_nickname(), public.set_my_nickname(text),
  public.member_display_names(), public.activate_my_invite(), public.set_edition_archived(uuid,boolean)
  from public, anon;
grant execute on function public.my_nickname(), public.set_my_nickname(text),
  public.member_display_names(), public.activate_my_invite(), public.set_edition_archived(uuid,boolean)
  to authenticated;
revoke all on function stregacontrol_private.require_current_map() from public, anon, authenticated;
commit;
