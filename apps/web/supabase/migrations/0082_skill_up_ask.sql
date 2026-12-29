-- The WonderApps dashboard's Refresh asks WonderWorks to work Skill Up's totals out at that moment (owner,
-- 2026-12-29). This makes the key it asks with, at random and here, so nobody handles it: one platform document
-- the server checks (src/server/skillup/totals.ts), and one view only the portal's role can read. The key allows that
-- count and nothing else. Only adds; run again, it keeps the key. Skipped where the portal's schema and role don't exist.
do $migration$
begin
  if exists (select 1 from pg_namespace where nspname = 'wonderapps_dashboard') and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    insert into wonderjobs.tenants (id) values ('__platform__') on conflict do nothing;
    insert into wonderjobs.app_state (tenant_id, store, state)
      values ('__platform__', 'wj.skillupask', jsonb_build_object('key', encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex')))
      on conflict do nothing;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_ask as
      select s.state ->> 'key' as key from wonderjobs.app_state s where s.tenant_id = '__platform__' and s.store = 'wj.skillupask' $view$;
    execute 'revoke all on wonderapps_dashboard.skill_up_ask from public, anon, authenticated';
    execute 'grant select on wonderapps_dashboard.skill_up_ask to wonderapps_dashboard';
  end if;
end
$migration$;
