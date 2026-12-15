-- Administrative temporary passwords. Existing sessions lose application access.
begin;
create table stregacontrol_private.password_resets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  generation uuid not null,
  phase text not null check (phase in ('pending','ready','completing','done')),
  valid_after timestamptz not null,
  expires_at timestamptz not null
);
alter table stregacontrol_private.password_resets enable row level security;
revoke all on stregacontrol_private.password_resets from public, anon, authenticated;

-- A reset also establishes a permanent minimum session creation time.
create function stregacontrol_private.session_since(p_user uuid, p_session text, p_since timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.sessions s where s.user_id=p_user
    and s.id::text=p_session and s.created_at >= p_since);
$$;
revoke all on function stregacontrol_private.session_since(uuid,text,timestamptz) from public, anon, authenticated;

create or replace function stregacontrol_private.has_role(allowed text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from stregacontrol_private.members m
    where m.user_id=(select auth.uid()) and m.role=any(allowed)
      and not exists (select 1 from stregacontrol_private.password_resets r
        where r.user_id=m.user_id and (r.phase <> 'done' or not
          stregacontrol_private.session_since(m.user_id,auth.jwt()->>'session_id',r.valid_after))));
$$;
create or replace function public.current_member_role()
returns text language sql stable security definer set search_path = '' as $$
  select m.role from stregacontrol_private.members m where m.user_id=(select auth.uid())
    and stregacontrol_private.has_role(array[m.role]);
$$;

create function public.password_reset_status()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case
    when r.phase='done' and stregacontrol_private.session_since(r.user_id,auth.jwt()->>'session_id',r.valid_after) then 'normal'
    when r.phase='ready' and r.expires_at > now() and stregacontrol_private.session_since(r.user_id,auth.jwt()->>'session_id',r.valid_after) then 'change'
    else 'blocked' end
    from stregacontrol_private.password_resets r where r.user_id=auth.uid()), 'normal');
$$;

-- Only the trusted server may advance reset state after verifying the caller.
create function public.password_reset_begin(p_actor uuid, p_target uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare g uuid := gen_random_uuid(); r stregacontrol_private.password_resets;
begin
  if p_actor=p_target or not exists(select 1 from stregacontrol_private.members where user_id=p_actor and role='admin')
    or not exists(select 1 from stregacontrol_private.members where user_id=p_target) then
    raise exception 'Access denied' using errcode='42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_target::text, 47219));
  select * into r from stregacontrol_private.password_resets where user_id=p_target;
  if found and r.phase <> 'done' and (r.phase in ('pending','completing') and r.expires_at > clock_timestamp()
    or r.phase='ready' and r.valid_after > clock_timestamp() - interval '15 seconds') then
    raise exception 'Reset in progress' using errcode='55000';
  end if;
  insert into stregacontrol_private.password_resets(user_id,generation,phase,valid_after,expires_at)
    values(p_target,g,'pending',clock_timestamp(),clock_timestamp()+interval '2 minutes')
    on conflict(user_id) do update set generation=g,phase='pending',
      valid_after=excluded.valid_after,expires_at=excluded.expires_at;
  insert into stregacontrol_private.member_audit(actor_id,target_id,action)
    values(p_actor,p_target,'password_reset_requested');
  return g;
end $$;
create function public.password_reset_ready(p_target uuid,p_generation uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update stregacontrol_private.password_resets set phase='ready',valid_after=clock_timestamp(),
    expires_at=clock_timestamp()+interval '24 hours'
    where user_id=p_target and generation=p_generation and phase='pending';
  return found;
end $$;
create function public.password_reset_claim(p_target uuid,p_session uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare g uuid; r stregacontrol_private.password_resets;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_target::text, 47219));
  select * into r from stregacontrol_private.password_resets where user_id=p_target for update;
  if not found or r.phase <> 'ready' or r.expires_at <= clock_timestamp()
    or not stregacontrol_private.session_since(p_target,p_session::text,r.valid_after) then
    raise exception 'Reset unavailable' using errcode='42501';
  end if;
  update stregacontrol_private.password_resets set phase='completing',
    expires_at=clock_timestamp()+interval '2 minutes' where user_id=p_target;
  return r.generation;
end $$;
create function public.password_reset_finish(p_target uuid,p_generation uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update stregacontrol_private.password_resets set phase='done',valid_after=clock_timestamp(),
    expires_at=clock_timestamp() where user_id=p_target and generation=p_generation and phase='completing';
  if not found then return false; end if;
  insert into stregacontrol_private.member_audit(actor_id,target_id,action)
    values(p_target,p_target,'password_reset_completed');
  return true;
end $$;
revoke all on function public.password_reset_status() from public, anon;
grant execute on function public.password_reset_status() to authenticated;
revoke all on function public.password_reset_begin(uuid,uuid),public.password_reset_ready(uuid,uuid),
  public.password_reset_claim(uuid,uuid),public.password_reset_finish(uuid,uuid) from public, anon, authenticated;
grant execute on function public.password_reset_begin(uuid,uuid),public.password_reset_ready(uuid,uuid),
  public.password_reset_claim(uuid,uuid),public.password_reset_finish(uuid,uuid) to service_role;
commit;
