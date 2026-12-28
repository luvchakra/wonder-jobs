-- Keeps our own and test accounts out of every number on the WonderApps portal (owner, 2026-12-28: "ensure it never
-- includes any data related to test accounts or accounts that i am using for development"). One rule, `left_out`, used by
-- the new-members view here and by WonderApps' script, which applies it to everything else the portal's role reads.
-- Only what that read-only role sees changes. Our own addresses are typed into the live database, never written here.
-- Skipped where the portal's schema and role don't exist (test databases).
do $migration$
begin
  if to_regclass('wonderapps_dashboard.excluded_accounts') is not null and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    -- LIKE patterns, compared in lower case. Private: the portal's role can't read them.
    create table if not exists wonderapps_dashboard.own_addresses (pattern text primary key);
    alter table wonderapps_dashboard.own_addresses enable row level security;
    execute 'revoke all on wonderapps_dashboard.own_addresses from public, anon, authenticated, wonderapps_dashboard';

    -- Staff, reserved test addresses, our own addresses and the accounts listed by hand; then companies none of whose
    -- members counts. An id is never null: one null would make every number zero.
    execute $view$
      create or replace view wonderapps_dashboard.left_out as
      with people as (
        select u.id::text as id
        from auth.users u
        where split_part(lower(u.email), '@', 2) ~ '(^|[.])example[.](com|org|net)$|[.](example|test|invalid|localhost)$'
          or exists (select 1 from wonderapps_dashboard.own_addresses a where lower(u.email) like lower(a.pattern))
        union
        select s.tenant_id from wonderjobs.staff_accounts s
        union
        select x.tenant_id from wonderapps_dashboard.excluded_accounts x where x.tenant_id is not null
      )
      select p.id, 'account'::text as kind from people p
      union all
      select o.id, 'company'::text as kind
      from wonderjobs.hiring_orgs o
      where not exists (
        select 1 from wonderjobs.hiring_members m
        where m.org_id = o.id and not exists (select 1 from people p where p.id = m.tenant_id)
      )
    $view$;
    execute 'revoke all on wonderapps_dashboard.left_out from public, anon, authenticated';

    -- Contact messages can be sent without signing in, so ours are found by their address too.
    execute $view$
      create or replace view wonderapps_dashboard.left_out_messages as
      select c.id
      from wonderjobs.contact_messages c
      where split_part(lower(c.email), '@', 2) ~ '(^|[.])example[.](com|org|net)$|[.](example|test|invalid|localhost)$'
        or exists (select 1 from wonderapps_dashboard.own_addresses a where lower(c.email) like lower(a.pattern))
        or exists (
          select 1 from wonderapps_dashboard.left_out o left join auth.users u on u.id::text = o.id
          where o.id = c.tenant_id or lower(u.email) = lower(c.email)
        )
    $view$;
    execute 'revoke all on wonderapps_dashboard.left_out_messages from public, anon, authenticated';
    execute 'grant select on wonderapps_dashboard.left_out_messages to wonderapps_dashboard';
    -- Restrictive, so it holds on top of the role's own policy, whatever that one is reset to.
    if not exists (select 1 from pg_policy where polname = 'wonderapps_dashboard_not_ours' and polrelid = 'wonderjobs.contact_messages'::regclass) then
      execute $policy$
        create policy wonderapps_dashboard_not_ours on wonderjobs.contact_messages as restrictive for select to wonderapps_dashboard
        using (not exists (select 1 from wonderapps_dashboard.left_out_messages o where o.id = contact_messages.id))
      $policy$;
    end if;

    -- As in 0074, with its own list of who to leave out replaced by the shared rule.
    execute $view$
      create or replace view wonderapps_dashboard.new_members_by_source as
      select (u.email_confirmed_at at time zone 'Asia/Kolkata')::date as day,
        coalesce(m.source, 'unknown') as source,
        coalesce(m.medium, '') as medium,
        coalesce(m.campaign, '') as campaign,
        coalesce(m.landing, '') as landing,
        count(*)::int as members
      from auth.users u
      left join wonderjobs.member_sources m on m.tenant_id = u.id
      where u.email_confirmed_at is not null and u.deleted_at is null
        and not exists (select 1 from wonderapps_dashboard.left_out o where o.id = u.id::text)
      group by 1, 2, 3, 4, 5
    $view$;
  end if;
end
$migration$;
