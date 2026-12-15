-- Production preflight recorded by Supabase migration stregacontrol_reconcile_0005.
-- Already applied to production. Do not replay the release blindly.
do $$
begin
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname in ('base_maps','editions','zones','poi','elements','change_log')
      and c.relkind='r' and c.relrowsecurity) <> 6 then
    raise exception 'Unexpected application RLS state';
  end if;
  if to_regprocedure('stregacontrol_private.has_role(text[])') is null
     or to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Required security functions missing';
  end if;
  if not exists (select 1 from pg_proc where oid='stregacontrol_private.has_role(text[])'::regprocedure
      and prosecdef and proconfig @> array['search_path=""']) then
    raise exception 'Unexpected role function configuration';
  end if;
  if not exists (select 1 from stregacontrol_private.members m join auth.users u on u.id=m.user_id
      where m.role='admin' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then
    raise exception 'Confirmed administrator required';
  end if;
  if (select count(*) from pg_constraint where conrelid='public.elements'::regclass
      and conname in ('elements_coordinates_range','elements_quantity_positive')) <> 2 then
    raise exception 'Expected integrity constraints missing';
  end if;
  if has_table_privilege('authenticated','stregacontrol_private.members','select,insert,update,delete')
     or has_function_privilege('anon','stregacontrol_private.has_role(text[])','execute') then
    raise exception 'Unexpected private privileges';
  end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname in ('base_maps','editions','zones','poi','elements','change_log')
      and (has_table_privilege('anon',c.oid,'select') or has_table_privilege('anon',c.oid,'insert,update,delete'))) then
    raise exception 'Unexpected anonymous table privileges';
  end if;
end $$;