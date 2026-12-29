-- Find without an account (owner, 2026-12-29): how often some words were searched on a day, in which module and place.
-- No visitor, account, address or device: a row is a count, and the same search by two people is one row.
create table if not exists wonderjobs.visitor_searches (
  day date not null,
  module text not null check (module ~ '^[a-z]{2,20}$'),
  words text not null default '' check (length(words) <= 80),
  places text not null default '' check (length(places) <= 120),
  searches integer not null default 1,
  found_nothing integer not null default 0,
  primary key (day, module, words, places)
);
alter table wonderjobs.visitor_searches enable row level security;
revoke all on wonderjobs.visitor_searches from public, anon, authenticated;
grant all on wonderjobs.visitor_searches to service_role;

-- Counts one search in a single step, and answers how many there were that day in all.
create or replace function wonderjobs.count_visitor_search(p_day date, p_module text, p_words text, p_places text, p_found boolean)
returns integer
language plpgsql
set search_path = ''
as $$
begin
  insert into wonderjobs.visitor_searches as v (day, module, words, places, searches, found_nothing)
  values (p_day, p_module, p_words, p_places, 1, case when p_found then 0 else 1 end)
  on conflict (day, module, words, places) do update
    set searches = v.searches + 1, found_nothing = v.found_nothing + excluded.found_nothing;
  return (select coalesce(sum(s.searches), 0)::integer from wonderjobs.visitor_searches s where s.day = p_day);
end
$$;
revoke all on function wonderjobs.count_visitor_search(date, text, text, text, boolean) from public, anon, authenticated;
grant execute on function wonderjobs.count_visitor_search(date, text, text, text, boolean) to service_role;

-- Totals by day and module, never the words: what Admin → Visitor searches counts from.
create or replace view wonderjobs.visitor_search_days with (security_invoker = true) as
  select day, module, sum(searches)::int as searches, sum(found_nothing)::int as found_nothing
  from wonderjobs.visitor_searches
  group by 1, 2;
revoke all on wonderjobs.visitor_search_days from public, anon, authenticated;
grant select on wonderjobs.visitor_search_days to service_role;

-- The same totals for the WonderApps portal. Skipped where its schema doesn't exist.
do $migration$
begin
  if to_regclass('wonderapps_dashboard.excluded_accounts') is not null and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    execute $view$
      create or replace view wonderapps_dashboard.visitor_searches as
      select day, module, sum(searches)::int as searches, sum(found_nothing)::int as found_nothing
      from wonderjobs.visitor_searches
      group by 1, 2
    $view$;
    execute 'revoke all on wonderapps_dashboard.visitor_searches from public, anon, authenticated';
    execute 'grant select on wonderapps_dashboard.visitor_searches to wonderapps_dashboard';
  end if;
end
$migration$;
notify pgrst, 'reload schema';
