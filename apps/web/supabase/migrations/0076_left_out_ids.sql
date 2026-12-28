-- Lets our own server read which accounts are left out of the numbers (the rule in 0075), so Admin → Courses →
-- Analytics follows the same rule. Ids only, for the service role only; one array, so no row limit cuts it short.
-- Empty where the portal's schema doesn't exist (test databases). Only reads.
create or replace function wonderjobs.left_out_accounts()
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if to_regclass('wonderapps_dashboard.left_out') is null then
    return '{}';
  end if;
  return array(select o.id from wonderapps_dashboard.left_out o where o.kind = 'account');
end
$$;
revoke all on function wonderjobs.left_out_accounts() from public, anon, authenticated;
grant execute on function wonderjobs.left_out_accounts() to service_role;
notify pgrst, 'reload schema';
