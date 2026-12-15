-- Production correction recorded as stregacontrol_notification_text_encoding.
create or replace function stregacontrol_private.notify_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.assigned_to is not null and new.assigned_to is distinct from auth.uid() and
    (tg_op = 'INSERT' or new.assigned_to is distinct from old.assigned_to) and
    exists (select 1 from stregacontrol_private.members where user_id = new.assigned_to) then
    insert into public.notifications(user_id,edition_id,message)
      values(new.assigned_to,new.edition_id,case when tg_table_name = 'tasks'
        then ('Attivit' || chr(224) || ' assegnata') else 'Elemento assegnato' end);
  end if;
  return new;
end $$;
revoke all on function stregacontrol_private.notify_assignment() from public, anon, authenticated;
