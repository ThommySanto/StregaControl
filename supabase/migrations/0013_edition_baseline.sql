-- Baseline for comparing an edition's initial plan with its current inventory.
begin;
create table public.edition_baselines (
  edition_id uuid primary key references public.editions(id) on delete cascade,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  elements jsonb not null
);
alter table public.edition_baselines enable row level security;
revoke all on public.edition_baselines from public, anon, authenticated;
grant select on public.edition_baselines to authenticated;
create policy baseline_read on public.edition_baselines for select to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer'])));
create function public.capture_baseline(p_edition uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not stregacontrol_private.has_role(array['admin','organizer']) then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  insert into public.edition_baselines(edition_id,created_by,elements)
  select p_edition,auth.uid(),coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'name',e.name,'category',e.category,'type',e.type,'zone_id',e.zone_id,
    'x',e.x,'y',e.y,'quantity',e.quantity,'status',e.status) order by e.id),'[]'::jsonb)
  from public.elements e where e.edition_id = p_edition;
  insert into public.change_log(edition_id,user_id,action,resource_type,resource_id)
    values(p_edition,auth.uid(),'create','edition_baseline',p_edition);
end $$;
revoke all on function public.capture_baseline(uuid) from public, anon;
grant execute on function public.capture_baseline(uuid) to authenticated;
commit;
