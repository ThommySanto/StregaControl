-- Apply after 0007 on a test database. Preserve history when records are deleted.
begin;
alter table public.change_log drop constraint change_log_edition_id_fkey;
alter table public.change_log drop constraint change_log_user_id_fkey;
alter table public.change_log alter column user_id drop not null;
alter table public.change_log
  add column resource_type text,
  add column resource_id uuid,
  add column before_data jsonb,
  add column after_data jsonb;

drop policy if exists member_read on public.change_log;
create policy member_read on public.change_log for select to authenticated
  using ((select stregacontrol_private.has_role(array['admin','organizer'])));

create function stregacontrol_private.log_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  old_data jsonb;
  new_data jsonb;
  row_data jsonb;
  edition uuid;
  operation text;
begin
  if tg_op <> 'INSERT' then old_data := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then new_data := to_jsonb(new); end if;
  row_data := coalesce(new_data, old_data);
  if tg_table_name = 'editions' then
    edition := (row_data->>'id')::uuid;
  else
    edition := (row_data->>'edition_id')::uuid;
  end if;
  operation := case tg_op when 'INSERT' then 'create' when 'DELETE' then 'delete' else 'update' end;
  if tg_op = 'INSERT' and current_setting('stregacontrol.operation', true) = 'duplicate' then
    operation := 'duplicate';
  end if;
  if tg_op = 'UPDATE' and tg_table_name in ('elements','poi') and
     (old_data->'x', old_data->'y') is distinct from (new_data->'x', new_data->'y') then
    operation := 'move';
  end if;
  insert into public.change_log(edition_id,user_id,action,element_id,element_name,
    resource_type,resource_id,before_data,after_data)
  values(edition,auth.uid(),operation,
    case when tg_table_name = 'elements' then (row_data->>'id')::uuid end,
    coalesce(row_data->>'name',row_data->>'title'),tg_table_name,(row_data->>'id')::uuid,old_data,new_data);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function stregacontrol_private.log_change() from public, anon, authenticated;
create trigger editions_audit after insert or update or delete on public.editions
  for each row execute function stregacontrol_private.log_change();
create trigger zones_audit after insert or update or delete on public.zones
  for each row execute function stregacontrol_private.log_change();
create trigger poi_audit after insert or update or delete on public.poi
  for each row execute function stregacontrol_private.log_change();
create trigger elements_audit after insert or update or delete on public.elements
  for each row execute function stregacontrol_private.log_change();
commit;
