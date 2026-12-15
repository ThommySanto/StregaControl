-- TEST DATABASE ONLY. Before running, explicitly set
-- select set_config('stregacontrol.allow_test_fixtures','yes',false);
-- Run after all migrations using a database owner connection. Always rolls back.
begin;
do $$ begin
  if current_setting('stregacontrol.allow_test_fixtures',true) is distinct from 'yes' then
    raise exception 'Test fixture execution is disabled';
  end if;
end $$;
create temporary table fixture (admin uuid, organizer uuid, collaborator uuid, viewer uuid, outsider uuid,
  edition uuid, zone uuid, element uuid, map uuid);
insert into fixture values (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),
  gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'9de2afd3-84d7-4ffd-83fb-f172b584a4d0');
grant select on fixture to anon, authenticated;
insert into auth.users(id,email,email_confirmed_at,is_anonymous)
select u.id,u.id::text || '@example.invalid',now(),false from fixture f
cross join lateral unnest(array[f.admin,f.organizer,f.collaborator,f.viewer,f.outsider]) u(id);
insert into stregacontrol_private.members(user_id,role)
select u.id,u.role from fixture f cross join lateral
  (values (f.admin,'admin'),(f.organizer,'organizer'),(f.collaborator,'collaborator'),(f.viewer,'viewer')) u(id,role);
insert into public.base_maps(id,name,svg_data) select map,'Test','<svg viewBox="0 0 1 1"/>' from fixture;
insert into public.editions(id,name,year,base_map_id) select edition,'Test',9876,map from fixture;
insert into public.zones(id,edition_id,name,center_x,center_y) select zone,edition,'Test',0.5,0.5 from fixture;
insert into public.elements(id,edition_id,zone_id,category,type,name,x,y,assigned_to)
select element,edition,zone,'audio','cassa','Test',0.5,0.5,collaborator from fixture;

create function pg_temp.assert_true(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',label; end if; end $$;
create function pg_temp.expect_denied(statement text) returns void language plpgsql as $$
begin
  begin execute statement; exception when insufficient_privilege or check_violation or foreign_key_violation then return; end;
  raise exception 'Expected denial: %',statement;
end $$;

set local role anon;
select pg_temp.expect_denied('select * from public.elements');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select outsider::text from fixture),true);
select pg_temp.assert_true((select count(*)=0 from public.elements),'non-member cannot read');
select pg_temp.expect_denied('select public.admin_change_member((select admin from fixture),null)');
select pg_temp.expect_denied('select public.set_my_nickname(''outsider'')');
select pg_temp.assert_true(not public.activate_my_invite(),'outsider cannot activate without invite');
select set_config('request.jwt.claim.sub',(select viewer::text from fixture),true);
select public.set_my_nickname('Viewer Test');
select pg_temp.assert_true(public.my_nickname()='Viewer Test','nickname saved');
select pg_temp.expect_denied('select public.set_edition_archived((select edition from fixture),true)');
select pg_temp.assert_true((select count(*)=1 from public.elements where id=(select element from fixture)),'viewer reads');
with changed as (update public.elements set name='Blocked' where id=(select element from fixture) returning id)
select pg_temp.assert_true((select count(*)=0 from changed),'viewer cannot write');
select set_config('request.jwt.claim.sub',(select collaborator::text from fixture),true);
with changed as (update public.elements set name='Allowed' where id=(select element from fixture) returning id)
select pg_temp.assert_true((select count(*)=1 from changed),'collaborator edits assigned element');
select pg_temp.expect_denied('select public.admin_change_member((select admin from fixture),null)');
select pg_temp.expect_denied('update public.elements set x=2 where id=(select element from fixture)');
select set_config('request.jwt.claim.sub',(select admin::text from fixture),true);
select public.set_edition_archived((select edition from fixture),true);
select pg_temp.assert_true((select archived_at is not null from public.editions where id=(select edition from fixture)),'edition archived');
select public.set_edition_archived((select edition from fixture),false);
select pg_temp.expect_denied('select public.admin_change_member((select admin from fixture),null)');
select public.admin_change_member((select collaborator from fixture),null);
select set_config('request.jwt.claim.sub',(select collaborator::text from fixture),true);
select pg_temp.assert_true((select count(*)=0 from public.elements),'revocation affects next request');
reset role;
insert into stregacontrol_private.member_invites(user_id,requested_role)
select outsider,'viewer' from fixture;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select outsider::text from fixture),true);
select pg_temp.assert_true(public.activate_my_invite(),'confirmed invite activates');
select pg_temp.assert_true(public.current_member_role()='viewer','invited role is preserved');
select pg_temp.expect_denied('select public.admin_change_member((select outsider from fixture),''admin'')');
reset role;
select pg_temp.assert_true(exists(select 1 from stregacontrol_private.member_audit
  where target_id=(select outsider from fixture) and action='activate_invite'),'activation audited');
-- Material operations use the same synthetic transaction and caller RLS.
create temporary table material_fixture (a uuid, b uuid);
insert into material_fixture values (gen_random_uuid(),gen_random_uuid());
grant select on material_fixture to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub',(select admin::text from fixture),true);
insert into public.elements(id,edition_id,zone_id,category,type,name,x,y,quantity)
select a,edition,zone,'audio','cassa','Cassa test',.4,.4,4 from material_fixture cross join fixture;
select public.split_material(a,(select updated_at from public.elements where id=a),2,.6,.6,zone)
  from material_fixture cross join fixture;
select pg_temp.assert_true((select quantity=2 from public.elements where id=(select a from material_fixture)),
  'split preserves remaining quantity');
select pg_temp.assert_true((select sum(quantity)=4 from public.elements where edition_id=(select edition from fixture)
  and name='Cassa test'),'split preserves total');
select public.merge_material(a,(select updated_at from public.elements where id=a),
  (select id from public.elements where edition_id=fixture.edition and name='Cassa test' and id<>a),
  (select updated_at from public.elements where edition_id=fixture.edition and name='Cassa test' and id<>a))
  from material_fixture cross join fixture;
select pg_temp.assert_true((select quantity=4 from public.elements where id=(select a from material_fixture)),
  'merge preserves total');
select pg_temp.expect_denied('insert into public.elements(edition_id,category,type,name,x,y) select edition,''elettrico'',''passacavi'',''Test'',.2,.2 from fixture');
select set_config('request.jwt.claim.sub',(select viewer::text from fixture),true);
do $$ begin
  begin
    perform public.split_material((select a from material_fixture),now(),1,.3,.3,null);
    raise exception 'Viewer should not split';
  exception when no_data_found or insufficient_privilege then null;
  end;
end $$;
reset role;
-- Edition creation and duplicate-year handling on the current map.
set local role authenticated;
select set_config('request.jwt.claim.sub',(select organizer::text from fixture),true);
select pg_temp.assert_true(public.create_edition('Edizione test',9877,(select map from fixture)) is not null,
  'organizer creates edition');
do $$ begin
  begin
    perform public.create_edition('Duplicata',9877,(select map from fixture));
    raise exception 'Duplicate year should be rejected';
  exception when unique_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub',(select viewer::text from fixture),true);
select pg_temp.expect_denied('select public.create_edition(''Bloccata'',9878,(select map from fixture))');
select pg_temp.expect_denied('select public.password_reset_begin((select admin from fixture),(select viewer from fixture))');
reset role;

-- A reset blocks existing sessions and requires a newly created session.
create temporary table reset_fixture (old_session uuid, fresh_session uuid, final_session uuid, generation uuid);
insert into reset_fixture values (gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),null);
grant select on reset_fixture to authenticated;
insert into auth.sessions(id,user_id,created_at,updated_at)
  select old_session,viewer,clock_timestamp()-interval '1 minute',clock_timestamp()-interval '1 minute'
  from reset_fixture cross join fixture;
update reset_fixture set generation=public.password_reset_begin((select admin from fixture),(select viewer from fixture));
select pg_temp.assert_true(public.password_reset_ready((select viewer from fixture),(select generation from reset_fixture)),
  'reset ready');
set local role authenticated;
select set_config('request.jwt.claim.sub',(select viewer::text from fixture),true);
select set_config('request.jwt.claims',json_build_object('sub',(select viewer::text from fixture),
  'session_id',(select old_session::text from reset_fixture))::text,true);
select pg_temp.assert_true(public.password_reset_status()='blocked','old session blocked');
select pg_temp.assert_true(public.current_member_role() is null,'old session has no role');
reset role;
insert into auth.sessions(id,user_id,created_at,updated_at)
  select fresh_session,viewer,clock_timestamp()+interval '1 second',clock_timestamp()
  from reset_fixture cross join fixture;
set local role authenticated;
select set_config('request.jwt.claims',json_build_object('sub',(select viewer::text from fixture),
  'session_id',(select fresh_session::text from reset_fixture))::text,true);
select pg_temp.assert_true(public.password_reset_status()='change','fresh session must change password');
select pg_temp.assert_true((select count(*)=0 from public.elements),'temporary password has no data access');
reset role;
select pg_temp.assert_true(public.password_reset_claim((select viewer from fixture),(select fresh_session from reset_fixture))
  =(select generation from reset_fixture),'claim reset');
select pg_temp.assert_true(public.password_reset_finish((select viewer from fixture),(select generation from reset_fixture)),
  'finish reset');
insert into auth.sessions(id,user_id,created_at,updated_at)
  select final_session,viewer,clock_timestamp()+interval '2 seconds',clock_timestamp()
  from reset_fixture cross join fixture;
set local role authenticated;
select set_config('request.jwt.claims',json_build_object('sub',(select viewer::text from fixture),
  'session_id',(select final_session::text from reset_fixture))::text,true);
select pg_temp.assert_true(public.password_reset_status()='normal','new session after reset');
select pg_temp.assert_true(public.current_member_role()='viewer','role restored after reset');
reset role;
rollback;
