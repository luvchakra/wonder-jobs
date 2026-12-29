-- Skill Up's totals for the WonderApps dashboard (owner, 2026-12-29): eight read-only views over one platform document,
-- wj.skilluptotals, which the server works out every four hours (src/server/skillup/totals.ts). Counts and course names
-- only; the portal's role reads these views and no member's document. No document yet means no rows, never zeros.
-- Only adds. Skipped where the portal's schema and role don't exist (test databases).
do $migration$
declare v text;
begin
  if exists (select 1 from pg_namespace where nspname = 'wonderapps_dashboard') and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    execute $view$ create or replace view wonderapps_dashboard.skill_up_status as
      select (s.state ->> 'updated_at')::timestamptz as updated_at, (s.state ->> 'recorded_from')::date as recorded_from
      from wonderjobs.app_state s where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_periods as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'periods') as r(days int, span text, learners int, came_back int, opens int, lessons_finished int, minutes int, tests int, certificates int, touch_pct numeric, audio_pct numeric)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_days as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'by_day') as r(day date, learners int, lessons_finished int, minutes int)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_funnel as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'funnel') as r(step int, label text, members int)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_courses as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'courses') as r(slug text, title text, topic text, level text, format text, open boolean, lessons int, learners int, finished int, minutes int, waiting int, stopped int, stop_lesson text, stop_count int, exam_tried int, exam_passed int, certificates int, ratings int, stars numeric)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_findings as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'findings') as r(days int, side text, place int, text text, detail text)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_topics as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'topics') as r(topic text, interested int, courses int, requests int)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_wanted as
      select r.* from wonderjobs.app_state s, jsonb_to_recordset(s.state -> 'wanted') as r(name text, members int)
      where s.tenant_id = '__platform__' and s.store = 'wj.skilluptotals' $view$;
    foreach v in array array['skill_up_status','skill_up_periods','skill_up_days','skill_up_funnel','skill_up_courses','skill_up_findings','skill_up_topics','skill_up_wanted'] loop
      execute format('revoke all on wonderapps_dashboard.%I from public, anon, authenticated', v);
      execute format('grant select on wonderapps_dashboard.%I to wonderapps_dashboard', v);
    end loop;
  end if;
end
$migration$;
