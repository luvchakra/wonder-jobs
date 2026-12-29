-- One row per member for the WonderApps portal's private Users page (owner, 2026-12-29). The portal reads it live and
-- keeps no copy; its role reads this view and none of the tables behind it.
--   Left out: our own and test accounts (left_out, 0075); anyone who said they are 16 or 17; anyone who hasn't agreed to
-- the privacy notice and given their age yet, since they may be under 18 and haven't been told.
--   Never here: anything a member writes or keeps in the app, their phone or city (Career Profile, Network), IP addresses,
-- keys, and counts that could tell something about health (bookings, replies to listings, reports).
--   Name and email are empty for a member who signs in only with Google: Google limits their use to what our privacy
-- page describes, and it doesn't describe this.
--   source stays empty, and Skill Up activity and course purchases are missing on purpose: the privacy notice and our
-- rules say the team sees those as totals, never who.
-- Skipped where the portal's schema and role don't exist (test databases). Only reads.
do $migration$
begin
  if to_regclass('wonderapps_dashboard.left_out') is not null and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    execute $view$
      create or replace view wonderapps_dashboard.users_list as
      select u.id::text as id,
        e.name,
        case when e.user_id is not null then u.email::text end as email,
        u.created_at as joined_at,
        coalesce(t.last_seen_at, u.last_sign_in_at) as last_seen_at,
        (select string_agg(distinct i.provider, ', ' order by i.provider) from auth.identities i where i.user_id = u.id) as sign_in_method,
        null::text as source,
        -- What they pay for (domain/billing/subscription.ts); the free period and testing plans don't count.
        coalesce(p.plan, 'Free') as plan,
        case
          when exists (select 1 from wonderjobs.app_state s where s.tenant_id = '__platform__' and s.store = 'wj.suspensions' and s.state->'people' ? u.id::text) then 'Suspended'
          when u.email_confirmed_at is null then 'Email not confirmed'
          else 'Active'
        end as status,
        jsonb_strip_nulls(jsonb_build_object(
          'Email confirmed', case when e.user_id is not null then u.email_confirmed_at is not null end,
          'Member number', (select n.number from wonderjobs.member_numbers n where n.tenant_id = u.id::text),
          'Privacy notice agreed', c.notice,
          'Weekly email', coalesce((select s.state->>'enabled' from wonderjobs.app_state s where s.tenant_id = u.id::text and s.store = 'wj.digest'), 'true') <> 'false',
          'Company', o.names,
          'Company role', o.roles,
          'Company jobs posted', (select count(*) from wonderjobs.employer_jobs e where e.created_by = u.id::text),
          'Saved jobs', (select count(*) from wonderjobs.app_state s, jsonb_object_keys(case when jsonb_typeof(s.state#>'{state,saved}') = 'object' then s.state#>'{state,saved}' else '{}' end) where s.tenant_id = u.id::text and s.store = 'wj.jobs'),
          'Job applications', (select count(*) from wonderjobs.app_state s, jsonb_object_keys(case when jsonb_typeof(s.state#>'{state,applications}') = 'object' then s.state#>'{state,applications}' else '{}' end) where s.tenant_id = u.id::text and s.store = 'wj.applications'),
          'Résumé files', (select count(*) from wonderjobs.resume_files r where r.tenant_id = u.id::text),
          'Connections', (select count(*) from wonderjobs.network_connections n where n.status = 'accepted' and u.id::text in (n.requester, n.recipient)),
          'Posts', (select count(*) from wonderjobs.network_updates n where n.tenant_id = u.id::text),
          'Items for sale', (select count(*) from wonderjobs.marketplace_listings m where m.seller_tenant = u.id::text),
          'Messages to our team', (select count(*) from wonderjobs.contact_messages m where m.tenant_id = u.id::text)
        )) as details
      from auth.users u
      -- What they typed when they signed up by email; signing in with Google never writes here.
      left join lateral (
        select i.user_id, coalesce(nullif(btrim(i.identity_data->>'full_name'), ''), nullif(btrim(i.identity_data->>'name'), '')) as name
        from auth.identities i where i.user_id = u.id and i.provider = 'email' limit 1
      ) e on true
      left join wonderjobs.tenants t on t.id = u.id::text
      cross join lateral (
        select max(r.notice_version) filter (where r.purpose = 'privacy_notice' and r.granted) as notice,
          bool_or(r.purpose = 'age_confirmation' and r.granted) as aged,
          bool_or(r.purpose = 'guardian_consent') as minor
        from wonderjobs.consent_records r where r.tenant_id = u.id::text
      ) c
      left join lateral (
        select string_agg(g.name, ', ' order by g.name) as names, string_agg(distinct m.role, ', ' order by m.role) as roles
        from wonderjobs.hiring_members m join wonderjobs.hiring_orgs g on g.id = m.org_id
        where m.tenant_id = u.id::text
      ) o on true
      left join lateral (
        select case
          when b.plan_ref = 'order:max' or exists (
            select 1 from wonderjobs.app_state s
            where s.tenant_id = '__platform__' and s.store = 'wj.plans'
              and (b.plan_ref in (s.state#>>'{priceRefs,max,stripe}', s.state#>>'{priceRefs,max,razorpay}') or s.state#>'{priceRefs,max,previous}' ? b.plan_ref)
          ) then 'Max' else 'Pro' end as plan
        from wonderjobs.billing_subscriptions b
        where b.tenant_id = u.id::text and b.status in ('active', 'past_due')
          and (b.plan_ref is null or b.plan_ref not like 'order:%' or (b.status = 'active' and b.current_period_end > now()))
        order by 1 limit 1
      ) p on true
      where u.deleted_at is null
        and c.aged and c.notice is not null and c.minor is not true
        and not exists (select 1 from wonderapps_dashboard.left_out l where l.id = u.id::text)
    $view$;
    execute 'alter view wonderapps_dashboard.users_list owner to postgres';
    execute 'revoke all on wonderapps_dashboard.users_list from public, anon, authenticated, service_role, wonderapps_dashboard';
    execute 'grant select on wonderapps_dashboard.users_list to wonderapps_dashboard';
  end if;
end
$migration$;
