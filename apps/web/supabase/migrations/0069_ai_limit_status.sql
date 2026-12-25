-- What the WonderApps dashboard shows about WonderWorks AI's monthly limit (owner, 2026-12-25: "send an alert to admin
-- and wonderapps dashboard"): one row, always, for the current month in India. Totals only: nobody's data, no question.
-- The numbers are kept by src/server/ai/budget.ts; a feature with a limit of its own (portfolio writing) isn't in them.
-- Skipped where the dashboard's schema and read-only role don't exist (test databases).
do $migration$
begin
  if exists (select 1 from pg_namespace where nspname = 'wonderapps_dashboard') and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    execute $view$
      create or replace view wonderapps_dashboard.ai_limit_status as
      with now_is as (select to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM') as month),
      budget as (
        select n.month, s.state as d, s.state -> 'months' -> n.month as m,
          coalesce(s.state #>> '{stopped,shared,at}', s.state ->> 'stoppedAt')::timestamptz as stopped
        from now_is n left join wonderjobs.app_state s on s.tenant_id = '__platform__' and s.store = 'wj.askai'
      )
      select month,
        round(coalesce((m ->> 'shared')::numeric, (m ->> 'micros')::numeric, 0) / 1000000, 4) as spent_usd,
        coalesce((d ->> 'limitUsd')::numeric, 5) as limit_usd,
        case when d ->> 'v' = '2' then coalesce((d ->> 'enabled')::boolean, true) else true end as ai_enabled,
        case when to_char(stopped at time zone 'Asia/Kolkata', 'YYYY-MM') = month then stopped end as limit_reached_at
      from budget
    $view$;
    execute 'revoke all on wonderapps_dashboard.ai_limit_status from public, anon, authenticated';
    execute 'grant select on wonderapps_dashboard.ai_limit_status to wonderapps_dashboard';
  end if;
end
$migration$;
