-- Sign-in emails (WJ-1370, WJ-1371).
-- 1. What was asked for lately, so robots can't use up the emails members need to sign in. Addresses and networks are
--    kept only as keyed hashes, for two days.
create table if not exists wonderjobs.sign_in_emails (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  address_hash text not null,
  network_hash text not null,
  -- Sent to an address with no confirmed account: these have their own ceiling, so they never use up members' emails.
  newcomer boolean not null
);
create index if not exists sign_in_emails_at_idx on wonderjobs.sign_in_emails (at desc);
alter table wonderjobs.sign_in_emails enable row level security;
revoke all on wonderjobs.sign_in_emails from anon, authenticated;
grant all on wonderjobs.sign_in_emails to service_role;

-- Whether one more sign-in email may be asked for, counted in the same step: 'ok', or which limit is reached.
create or replace function wonderjobs.sign_in_email_check(p_kind text, p_email text, p_address text, p_network text, p_address_hour int, p_network_hour int, p_newcomer_hour int, p_newcomer_day int)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_member boolean;
  is_newcomer boolean;
begin
  -- One at a time, so requests sent together can't all pass on the same count.
  perform pg_advisory_xact_lock(hashtext('wonderjobs.sign_in_emails'));
  delete from wonderjobs.sign_in_emails where at < now() - interval '2 days';
  if (select count(*) from wonderjobs.sign_in_emails where at > now() - interval '1 hour' and address_hash = p_address) >= p_address_hour then return 'address'; end if;
  if (select count(*) from wonderjobs.sign_in_emails where at > now() - interval '1 hour' and network_hash = p_network) >= p_network_hour then return 'network'; end if;
  select bool_or(u.email_confirmed_at is not null) into is_member from auth.users u where lower(u.email) = lower(p_email);
  -- A password reset for an address with no account sends nothing, so it doesn't count against newcomers.
  is_newcomer := case when p_kind = 'recover' then is_member is false else is_member is not true end;
  if is_newcomer then
    if (select count(*) from wonderjobs.sign_in_emails where at > now() - interval '1 hour' and newcomer) >= p_newcomer_hour then return 'newcomers'; end if;
    if (select count(*) from wonderjobs.sign_in_emails where at > now() - interval '1 day' and newcomer) >= p_newcomer_day then return 'newcomers'; end if;
  end if;
  insert into wonderjobs.sign_in_emails (address_hash, network_hash, newcomer) values (p_address, p_network, is_newcomer);
  return 'ok';
end
$$;
revoke all on function wonderjobs.sign_in_email_check(text, text, text, text, int, int, int, int) from public, anon, authenticated;
grant execute on function wonderjobs.sign_in_email_check(text, text, text, text, int, int, int, int) to service_role;

-- 2. A changed sign-in email is carried to the member's own rows that hold the old one, so their applications and
--    requests stay theirs (some are looked up by email), companies' emails reach them, and erasure finds everything.
--    Sign-in never depends on it: a row that can't be changed is left as it was.
create or replace function wonderjobs.sign_in_email_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was text := lower(old.email);
  now_is text := lower(new.email);
  r record;
begin
  if coalesce(was, '') = '' or coalesce(now_is, '') = '' or was = now_is then return new; end if;
  -- Row by row: one that clashes (someone applied to the same job from the new address before) doesn't stop the rest.
  for r in select id from wonderjobs.job_applications where applicant_tenant = new.id::text and lower(email) = was loop
    begin
      update wonderjobs.job_applications set email = now_is where id = r.id;
    exception when others then raise warning 'sign-in email not carried to application %: %', r.id, sqlerrm;
    end;
  end loop;
  for r in select id from wonderjobs.responses where responder_tenant = new.id::text and lower(email) = was loop
    begin
      update wonderjobs.responses set email = now_is where id = r.id;
    exception when others then raise warning 'sign-in email not carried to response %: %', r.id, sqlerrm;
    end;
  end loop;
  begin
    update wonderjobs.hiring_members set email = now_is where tenant_id = new.id::text and lower(email) = was;
    -- Courses an admin opened to chosen people, listed by email.
    update wonderjobs.app_state
      set state = replace(state::text, to_json(was)::text, to_json(now_is)::text)::jsonb, version = version + 1, updated_at = now()
      where tenant_id = '__platform__' and store = 'wj.courses' and position(to_json(was)::text in state::text) > 0;
  exception when others then raise warning 'sign-in email not carried to teams or courses: %', sqlerrm;
  end;
  return new;
exception when others then
  raise warning 'sign-in email change not carried: %', sqlerrm;
  return new;
end
$$;
revoke all on function wonderjobs.sign_in_email_changed() from public, anon, authenticated;
drop trigger if exists wonderjobs_sign_in_email_changed on auth.users;
create trigger wonderjobs_sign_in_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email) execute function wonderjobs.sign_in_email_changed();
notify pgrst, 'reload schema';
