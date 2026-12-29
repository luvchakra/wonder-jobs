-- Our own and test searches at /find stay out of the numbers (owner's rule, 2026-12-28; WJ-1772). They are kept as one
-- nameless daily total under 'ours', only so the day's limit still holds, and no view shows them. Changes no stored row.
create or replace view wonderjobs.visitor_search_days with (security_invoker = true) as
  select day, module, sum(searches)::int as searches, sum(found_nothing)::int as found_nothing
  from wonderjobs.visitor_searches
  where module <> 'ours'
  group by 1, 2;

do $migration$
begin
  if to_regclass('wonderapps_dashboard.visitor_searches') is not null then
    execute $view$
      create or replace view wonderapps_dashboard.visitor_searches as
      select day, module, sum(searches)::int as searches, sum(found_nothing)::int as found_nothing
      from wonderjobs.visitor_searches
      where module <> 'ours'
      group by 1, 2
    $view$;
  end if;
end
$migration$;
notify pgrst, 'reload schema';
