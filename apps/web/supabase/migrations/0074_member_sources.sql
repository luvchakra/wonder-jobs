-- Where each new member came from (WORKS-99): the kind of place, the tags on our own link and the first public page.
-- One row per account, written once. No address, device, IP address or search words. Goes with the account: the row
-- hangs off the sign-in identity, because a sign-up by email is saved before the account's first sign-in.
create table if not exists wonderjobs.member_sources (
  tenant_id uuid primary key references auth.users (id) on delete cascade,
  source text not null check (source in ('google','search','ai','youtube','instagram','facebook','linkedin','whatsapp','x','reddit','email','wonderapps','share','other','direct')),
  medium text not null default '' check (medium ~ '^[a-z0-9-]{0,40}$'),
  campaign text not null default '' check (campaign ~ '^[a-z0-9-]{0,40}$'),
  landing text not null default '' check (length(landing) <= 100),
  created_at timestamptz not null default now()
);
alter table wonderjobs.member_sources enable row level security;
revoke all on wonderjobs.member_sources from public, anon, authenticated;
grant all on wonderjobs.member_sources to service_role;

-- Saves it for an account made in the last 24 hours that has none yet; anything else changes nothing.
create or replace function wonderjobs.save_member_source(p_id uuid, p_email text, p_source text, p_medium text, p_campaign text, p_landing text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into wonderjobs.member_sources (tenant_id, source, medium, campaign, landing)
  select u.id, p_source, p_medium, p_campaign, p_landing
  from auth.users u
  where (u.id = p_id or (p_id is null and u.email = p_email and not u.is_sso_user)) and u.created_at > now() - interval '24 hours'
  on conflict (tenant_id) do nothing
$$;
revoke all on function wonderjobs.save_member_source(uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function wonderjobs.save_member_source(uuid, text, text, text, text, text) to service_role;

-- Our own team, left out of the count: an admin's account is noted when they open the admin portal (server/memberSource.ts).
create table if not exists wonderjobs.staff_accounts (
  tenant_id text primary key references wonderjobs.tenants (id) on delete cascade
);
alter table wonderjobs.staff_accounts enable row level security;
revoke all on wonderjobs.staff_accounts from public, anon, authenticated;
grant all on wonderjobs.staff_accounts to service_role;

-- Totals for the WonderApps portal: each person with a usable account once, on the day its email was confirmed (Google
-- confirms it at once), India time. Staff, test addresses and the portal's own exclusions are left out here, so its role
-- reads this view and none of those lists. Skipped where the portal's schema and role don't exist (test databases).
do $migration$
begin
  if to_regclass('wonderapps_dashboard.excluded_accounts') is not null and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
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
        and split_part(lower(u.email), '@', 2) !~ '(^|[.])example[.](com|org|net)$|[.](example|test|invalid|localhost)$'
        and not exists (select 1 from wonderjobs.staff_accounts s where s.tenant_id = u.id::text)
        and not exists (select 1 from wonderapps_dashboard.excluded_accounts x where x.tenant_id = u.id::text)
      group by 1, 2, 3, 4, 5
    $view$;
    execute 'revoke all on wonderapps_dashboard.new_members_by_source from public, anon, authenticated';
    execute 'grant select on wonderapps_dashboard.new_members_by_source to wonderapps_dashboard';
  end if;
end
$migration$;
notify pgrst, 'reload schema';
