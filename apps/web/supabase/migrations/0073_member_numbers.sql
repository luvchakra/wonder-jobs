-- The order members joined in, for the Founding member badge (the first 100 real members; the rule itself is set in
-- Admin → Founding members). A number is given once, when the account agrees to the privacy notice, never changes and
-- is never given to anyone else. It goes with the account when that is deleted.
create sequence if not exists wonderjobs.member_number_seq;
create table if not exists wonderjobs.member_numbers (
  tenant_id text primary key references wonderjobs.tenants (id) on delete cascade,
  number int not null unique,
  created_at timestamptz not null default now()
);
alter table wonderjobs.member_numbers enable row level security;
revoke all on wonderjobs.member_numbers from anon, authenticated;
grant all on wonderjobs.member_numbers to service_role;

-- The account's number, giving it the next one if it has none. One at a time, so two devices at once burn no number.
create or replace function wonderjobs.claim_member_number(p_tenant text) returns int
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  select number into n from wonderjobs.member_numbers where tenant_id = p_tenant;
  if n is not null then return n; end if;
  perform pg_advisory_xact_lock(hashtext('wonderjobs.member_numbers'));
  select number into n from wonderjobs.member_numbers where tenant_id = p_tenant;
  if n is not null then return n; end if;
  -- An erased account's late request adds nothing: there is no such tenant any more.
  if not exists (select 1 from wonderjobs.tenants where id = p_tenant) then return null; end if;
  insert into wonderjobs.member_numbers (tenant_id, number) values (p_tenant, nextval('wonderjobs.member_number_seq')) returning number into n;
  return n;
end
$$;
revoke all on function wonderjobs.claim_member_number(text) from public, anon, authenticated;
grant execute on function wonderjobs.claim_member_number(text) to service_role;
notify pgrst, 'reload schema';
