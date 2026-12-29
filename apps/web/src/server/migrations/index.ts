/**
 * Migration registry bundled into the server so `/api/admin/migrate` can run
 * without filesystem access. `supabase/migrations/*.sql` stays the source of
 * truth; a unit test asserts the two never drift.
 */
export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    name: "0001_wonderjobs_persistence.sql",
    sql: `-- WonderJobs persistence. All access is server-side with the service role;
-- RLS is enabled with no anon/authenticated policies so the publishable key
-- can never read or write tenant data. Everything lives in its own schema so
-- the project can host other things too.
create schema if not exists wonderjobs;

create table if not exists wonderjobs.tenants (
  id text primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- One JSON document per (tenant, store). The client stores (career, jobs
-- decisions, applications, automation policy, AI config, workflow runs and
-- schedules, external-action ledger, ui) sync here.
create table if not exists wonderjobs.app_state (
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  store text not null,
  state jsonb not null,
  version integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, store)
);
create index if not exists app_state_updated_at_idx on wonderjobs.app_state (updated_at);

-- BYOK provider secrets: ciphertext only (AES-256-GCM, app-side key).
create table if not exists wonderjobs.ai_provider_secrets (
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  provider text not null check (provider in ('anthropic', 'openai', 'gemini')),
  ciphertext text not null,
  masked text not null,
  model text,
  connected_at timestamptz not null default now(),
  last_verified_at timestamptz,
  last_error text,
  primary key (tenant_id, provider)
);

-- Append-only audit of external side effects (spec §46).
create table if not exists wonderjobs.action_audit (
  id bigint generated always as identity primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  action_id text not null,
  action_type text not null,
  event text not null,
  detail text,
  at timestamptz not null default now()
);
create index if not exists action_audit_tenant_idx on wonderjobs.action_audit (tenant_id, at desc);

alter table wonderjobs.tenants enable row level security;
alter table wonderjobs.app_state enable row level security;
alter table wonderjobs.ai_provider_secrets enable row level security;
alter table wonderjobs.action_audit enable row level security;

-- Only the server role may use the schema.
revoke all on schema wonderjobs from public, anon, authenticated;
grant usage on schema wonderjobs to service_role;
grant all on all tables in schema wonderjobs to service_role;
grant all on all sequences in schema wonderjobs to service_role;
alter default privileges in schema wonderjobs grant all on tables to service_role;
alter default privileges in schema wonderjobs grant all on sequences to service_role;

-- Expose the schema through PostgREST so the service-role client can reach it.
do $$
declare
  current_schemas text;
begin
  select coalesce(
    (select replace(setting, 'pgrst.db_schemas=', '')
       from pg_db_role_setting s
       join pg_roles r on r.oid = s.setrole
       cross join lateral unnest(s.setconfig) as setting
      where r.rolname = 'authenticator' and setting like 'pgrst.db_schemas=%'
      limit 1),
    'public, graphql_public') into current_schemas;
  if position('wonderjobs' in current_schemas) = 0 then
    execute format('alter role authenticator set pgrst.db_schemas = %L', current_schemas || ', wonderjobs');
  end if;
end $$;
notify pgrst, 'reload config';
`,
  },
  {
    name: "0002_state_batch.sql",
    sql: `-- Batched state writes: one round trip per save instead of three
-- (tenant touch, version read, upsert) per store. Called by the server with
-- the service role only; anon/authenticated never get execute.
create or replace function wonderjobs.put_state(p_tenant text, p_docs jsonb)
returns jsonb
language plpgsql
security definer
set search_path = wonderjobs, pg_temp
as $$
declare
  result jsonb := '{}'::jsonb;
  k text;
  v jsonb;
  ver integer;
  ts timestamptz := now();
begin
  insert into wonderjobs.tenants (id, last_seen_at) values (p_tenant, ts)
    on conflict (id) do update set last_seen_at = excluded.last_seen_at;
  for k, v in select key, value from jsonb_each(p_docs) loop
    insert into wonderjobs.app_state (tenant_id, store, state, version, updated_at)
      values (p_tenant, k, v, 1, ts)
      on conflict (tenant_id, store) do update
        set state = excluded.state, version = wonderjobs.app_state.version + 1, updated_at = ts
      returning version into ver;
    result := result || jsonb_build_object(k, jsonb_build_object('version', ver, 'updatedAt', ts));
  end loop;
  return result;
end $$;

revoke all on function wonderjobs.put_state(text, jsonb) from public, anon, authenticated;
grant execute on function wonderjobs.put_state(text, jsonb) to service_role;

-- Tenant reads fetch every store at once; the primary key (tenant_id, store) already serves that.
`,
  },
  {
    name: "0003_contact_messages.sql",
    sql: `-- "Contact us" messages from the landing page. Written by the server with the
-- service role only; the publishable key can never read or write them.
create table if not exists wonderjobs.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  topic text not null default 'general',
  message text not null,
  page text,
  user_agent text,
  tenant_id text,
  handled_at timestamptz
);
create index if not exists contact_messages_created_at_idx on wonderjobs.contact_messages (created_at desc);
alter table wonderjobs.contact_messages enable row level security;
revoke all on wonderjobs.contact_messages from anon, authenticated;
`,
  },
  {
    name: "0004_due_schedules.sql",
    sql: `-- Which tenants have a scheduled run due right now?
--
-- The cron would otherwise have to pull every tenant's whole workflow document (runs, events and all)
-- across the wire just to read a handful of timestamps out of it. This asks the database the question
-- the cron actually has, and gets back a list of tenant ids.
create or replace function wonderjobs.due_schedule_tenants(p_now timestamptz, p_limit integer default 200)
returns table (tenant_id text)
language sql
stable
security definer
set search_path = wonderjobs, pg_temp
as $$
  select s.tenant_id
    from wonderjobs.app_state s
   where s.store = 'wj.workflow'
     and exists (
       select 1
         from jsonb_each(
                case when jsonb_typeof(s.state -> 'state' -> 'schedules') = 'object'
                     then s.state -> 'state' -> 'schedules'
                     else '{}'::jsonb end
              ) as e(key, value)
        where coalesce((e.value ->> 'enabled')::boolean, false)
          and e.value ->> 'trigger' = 'schedule'
          -- Guard the cast: one malformed timestamp must not fail the query for every other tenant.
          and e.value ->> 'nextRunAt' ~ '^\\d{4}-\\d{2}-\\d{2}T'
          and (e.value ->> 'nextRunAt')::timestamptz <= p_now
          -- A schedule that already ran today has had its turn, whoever fired it. The browser applies the
          -- same rule (domain/workflow/schedule.ts), which is what lets the two schedulers coexist.
          and (e.value ->> 'lastRunAt' is null
               or e.value ->> 'lastRunAt' !~ '^\\d{4}-\\d{2}-\\d{2}T'
               or (e.value ->> 'lastRunAt')::timestamptz <= p_now - interval '12 hours')
     )
   order by s.updated_at desc
   limit p_limit;
$$;

revoke all on function wonderjobs.due_schedule_tenants(timestamptz, integer) from public, anon, authenticated;
grant execute on function wonderjobs.due_schedule_tenants(timestamptz, integer) to service_role;

create index if not exists app_state_store_idx on wonderjobs.app_state (store);
`,
  },
  {
    name: "0005_push_subscriptions.sql",
    sql: `-- Web Push subscriptions, one row per browser a candidate has turned notifications on in.
-- Written and read by the server with the service role only; the publishable key can never see them.
-- The endpoint is the natural key: the push service issues one per browser and reissues on renewal.
create table if not exists wonderjobs.push_subscriptions (
  endpoint text primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  last_error text
);
create index if not exists push_subscriptions_tenant_idx on wonderjobs.push_subscriptions (tenant_id);

alter table wonderjobs.push_subscriptions enable row level security;
revoke all on wonderjobs.push_subscriptions from anon, authenticated;
`,
  },
  {
    name: "0006_due_reminders.sql",
    sql: `-- Which tenants have a follow-up or interview worth mentioning right now?
--
-- Same reasoning as due_schedule_tenants (migration 0004): the cron's question is "who needs a
-- reminder", and asking the database that is far cheaper than pulling every tenant's applications
-- across the wire to read a list of dates. The window is generous on purpose — the caller applies the
-- exact per-kind lead time (server/workflow/reminders.ts); this only narrows the candidates.
create or replace function wonderjobs.due_reminder_tenants(p_now timestamptz, p_limit integer default 200)
returns table (tenant_id text)
language sql
stable
security definer
set search_path = wonderjobs, pg_temp
as $$
  select s.tenant_id
    from wonderjobs.app_state s
   where s.store = 'wj.applications'
     and exists (
       select 1
         from jsonb_each(
                case when jsonb_typeof(s.state -> 'state' -> 'applications') = 'object'
                     then s.state -> 'state' -> 'applications'
                     else '{}'::jsonb end
              ) as a(key, value),
              jsonb_array_elements(
                case when jsonb_typeof(a.value -> 'followUps') = 'array'
                     then a.value -> 'followUps'
                     else '[]'::jsonb end
              ) as f
        where not coalesce((f ->> 'done')::boolean, false)
          -- Guard the cast: one malformed date must not fail the query for every other tenant.
          and f ->> 'dueAt' ~ '^\\d{4}-\\d{2}-\\d{2}T'
          and (f ->> 'dueAt')::timestamptz between p_now - interval '1 day' and p_now + interval '2 days'
     )
   order by s.updated_at desc
   limit p_limit;
$$;

revoke all on function wonderjobs.due_reminder_tenants(timestamptz, integer) from public, anon, authenticated;
grant execute on function wonderjobs.due_reminder_tenants(timestamptz, integer) to service_role;
`,
  },
  {
    name: "0007_jobslake.sql",
    sql: `-- JobsLake: the platform-level job acquisition layer behind WonderJobs.
-- Platform data, not candidate data: sources, their runs, credentials, the audit trail and a warm
-- pool of public job postings. No row holds a candidate's identity, query text or profile.
-- Written and read by the server with the service role only (RLS on, no policies, anon and
-- authenticated revoked) — the same isolation as every other wonderjobs table.

-- Admin-added sources, and status overrides (paused/disabled) for built-in ones.
create table if not exists wonderjobs.jobslake_sources (
  id text primary key,
  record jsonb not null,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Source credentials: AES-256-GCM ciphertext only (app-side key). Sources reference them by id.
create table if not exists wonderjobs.jobslake_credentials (
  ref text primary key,
  ciphertext text not null,
  masked text not null,
  created_at timestamptz not null default now(),
  replaced_at timestamptz
);

-- One row per source per search/test/refresh. Counts only.
create table if not exists wonderjobs.jobslake_runs (
  id text primary key,
  source_id text not null,
  trigger text not null,
  request_id text,
  started_at timestamptz not null,
  duration_ms integer not null,
  outcome text not null,
  retrieved integer not null default 0,
  valid integer not null default 0,
  duplicates integer not null default 0,
  relevant integer,
  strong integer,
  error_code text,
  message text
);
create index if not exists jobslake_runs_source_idx on wonderjobs.jobslake_runs (source_id, started_at desc);
create index if not exists jobslake_runs_request_idx on wonderjobs.jobslake_runs (request_id);

-- Append-only audit trail of admin actions.
create table if not exists wonderjobs.jobslake_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  source_id text,
  detail jsonb not null default '{}'::jsonb
);
create index if not exists jobslake_audit_at_idx on wonderjobs.jobslake_audit (at desc);

-- Warm pool: canonical opportunities from recent searches, served alongside live retrieval.
create table if not exists wonderjobs.jobslake_opportunities (
  id text primary key,
  data jsonb not null,
  employer text not null,
  title text not null,
  posted_at timestamptz,
  last_observed_at timestamptz not null
);
create index if not exists jobslake_opportunities_observed_idx on wonderjobs.jobslake_opportunities (last_observed_at desc);

alter table wonderjobs.jobslake_sources enable row level security;
alter table wonderjobs.jobslake_credentials enable row level security;
alter table wonderjobs.jobslake_runs enable row level security;
alter table wonderjobs.jobslake_audit enable row level security;
alter table wonderjobs.jobslake_opportunities enable row level security;
revoke all on wonderjobs.jobslake_sources, wonderjobs.jobslake_credentials, wonderjobs.jobslake_runs, wonderjobs.jobslake_audit, wonderjobs.jobslake_opportunities from anon, authenticated;
`,
  },
  {
    name: "0008_billing_privacy_controls.sql",
    sql: `-- Billing (Stripe / Razorpay), privacy rights (GDPR / DPDP) and financial-record controls.
-- Same rules as every WonderJobs table: server-only access with the service role, RLS on,
-- nothing granted to anon/authenticated, and every query filtered by tenant in application code.

-- Current subscription per provider subscription. State, not history: history is the ledger below.
create table if not exists wonderjobs.billing_subscriptions (
  provider text not null check (provider in ('stripe', 'razorpay')),
  subscription_id text not null,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  customer_id text,
  plan_ref text,
  status text not null check (status in ('incomplete', 'active', 'past_due', 'paused', 'unpaid', 'canceled')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- Provider time of the last applied event (ISO 8601), used to ignore out-of-order deliveries.
  provider_updated_at text not null,
  last_event_id text,
  updated_at timestamptz not null default now(),
  primary key (provider, subscription_id)
);
create index if not exists billing_subscriptions_tenant_idx on wonderjobs.billing_subscriptions (tenant_id);

-- Every verified payment-provider event, in arrival order, hash-chained and append-only.
-- tenant_id deliberately has no foreign key: financial records are kept for the statutory
-- retention period even after the account itself is erased (GDPR Art. 17(3)(b), DPDP s.8(7)).
-- Only identifiers and amounts are stored, never the raw payload (it carries names and
-- addresses); payload_sha256 lets an auditor match a row to the provider's own copy.
create table if not exists wonderjobs.billing_ledger (
  seq bigint generated always as identity primary key,
  provider text not null check (provider in ('stripe', 'razorpay')),
  event_id text not null,
  provider_type text not null,
  kind text not null,
  tenant_id text,
  subscription_id text,
  amount bigint,
  currency text,
  occurred_at text not null,
  payload_sha256 text not null,
  outcome text not null,
  prev_hash text not null,
  hash text not null,
  recorded_at timestamptz not null default now(),
  unique (provider, event_id)
);
create index if not exists billing_ledger_tenant_idx on wonderjobs.billing_ledger (tenant_id, seq);

-- Appends one event under a lock so the chain can never fork, and returns the existing row for a
-- redelivered event (same provider + event id) instead of writing it twice.
-- hash = sha256(prev_hash | provider | event_id | provider_type | kind | tenant_id | subscription_id
--               | amount | currency | occurred_at | payload_sha256 | outcome), empty string for nulls.
create or replace function wonderjobs.append_billing_event(
  p_provider text, p_event_id text, p_provider_type text, p_kind text, p_tenant_id text, p_subscription_id text,
  p_amount bigint, p_currency text, p_occurred_at text, p_payload_sha256 text, p_outcome text
) returns table (out_seq bigint, out_duplicate boolean)
language plpgsql
security definer
set search_path = wonderjobs, pg_temp
as $$
declare
  v_prev text;
  v_hash text;
  v_seq bigint;
begin
  perform pg_advisory_xact_lock(hashtext('wonderjobs.billing_ledger'));
  select l.seq into v_seq from wonderjobs.billing_ledger l where l.provider = p_provider and l.event_id = p_event_id;
  if found then
    return query select v_seq, true;
    return;
  end if;
  select l.hash into v_prev from wonderjobs.billing_ledger l order by l.seq desc limit 1;
  v_prev := coalesce(v_prev, repeat('0', 64));
  v_hash := encode(sha256(convert_to(concat_ws('|', v_prev, p_provider, p_event_id, p_provider_type, p_kind,
    coalesce(p_tenant_id, ''), coalesce(p_subscription_id, ''), coalesce(p_amount::text, ''), coalesce(p_currency, ''),
    p_occurred_at, p_payload_sha256, p_outcome), 'UTF8')), 'hex');
  insert into wonderjobs.billing_ledger (provider, event_id, provider_type, kind, tenant_id, subscription_id, amount, currency, occurred_at, payload_sha256, outcome, prev_hash, hash)
  values (p_provider, p_event_id, p_provider_type, p_kind, p_tenant_id, p_subscription_id, p_amount, p_currency, p_occurred_at, p_payload_sha256, p_outcome, v_prev, v_hash)
  returning seq into v_seq;
  return query select v_seq, false;
end;
$$;
revoke all on function wonderjobs.append_billing_event(text, text, text, text, text, text, bigint, text, text, text, text) from public, anon, authenticated;
grant execute on function wonderjobs.append_billing_event(text, text, text, text, text, text, bigint, text, text, text, text) to service_role;

-- Data-subject requests (export, erasure). subject_ref is sha256(tenant id), so the record that an
-- erasure happened survives the erasure without keeping the identifier itself.
create table if not exists wonderjobs.privacy_requests (
  id bigint generated always as identity primary key,
  subject_ref text not null,
  kind text not null check (kind in ('export', 'erasure')),
  event text not null check (event in ('requested', 'completed', 'refused')),
  detail text,
  at timestamptz not null default now()
);
create index if not exists privacy_requests_subject_idx on wonderjobs.privacy_requests (subject_ref, at desc);

-- Notice acknowledgements and consents, one row per decision (never edited; a withdrawal is a new row).
create table if not exists wonderjobs.consent_records (
  id bigint generated always as identity primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  purpose text not null,
  notice_version text not null,
  granted boolean not null,
  at timestamptz not null default now()
);
create index if not exists consent_records_tenant_idx on wonderjobs.consent_records (tenant_id, at desc);

-- Append-only enforcement in the database itself, so it holds even for the service role.
create or replace function wonderjobs.forbid_mutation() returns trigger
language plpgsql
as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = '42501';
end;
$$;

create or replace trigger billing_ledger_append_only before update or delete on wonderjobs.billing_ledger
  for each row execute function wonderjobs.forbid_mutation();
create or replace trigger billing_ledger_no_truncate before truncate on wonderjobs.billing_ledger
  for each statement execute function wonderjobs.forbid_mutation();

create or replace trigger privacy_requests_append_only before update or delete on wonderjobs.privacy_requests
  for each row execute function wonderjobs.forbid_mutation();

-- Audit and consent rows can't be edited. They can still be deleted (the account-erasure cascade
-- relies on that), so the protection here is against alteration, not removal.
create or replace trigger action_audit_no_update before update on wonderjobs.action_audit
  for each row execute function wonderjobs.forbid_mutation();
create or replace trigger consent_records_no_update before update on wonderjobs.consent_records
  for each row execute function wonderjobs.forbid_mutation();

alter table wonderjobs.billing_subscriptions enable row level security;
alter table wonderjobs.billing_ledger enable row level security;
alter table wonderjobs.privacy_requests enable row level security;
alter table wonderjobs.consent_records enable row level security;
revoke all on wonderjobs.billing_subscriptions, wonderjobs.billing_ledger, wonderjobs.privacy_requests, wonderjobs.consent_records from anon, authenticated;
-- Explicit, in case this runs as a role other than the one whose default privileges 0001 set.
grant all on wonderjobs.billing_subscriptions, wonderjobs.billing_ledger, wonderjobs.privacy_requests, wonderjobs.consent_records to service_role;
grant all on all sequences in schema wonderjobs to service_role;
`,
  },
  {
    name: "0009_pin_trigger_search_path.sql",
    sql: `-- Pin the search_path of the append-only trigger function (Supabase security advisor:
-- function_search_path_mutable). It references nothing by name, so an empty path is enough
-- and leaves no schema an attacker could shadow.
alter function wonderjobs.forbid_mutation() set search_path = '';
`,
  },
  {
    name: "0010_resume_files.sql",
    sql: `-- Résumé files the candidate uploaded (their own PDF / Word résumé). Ciphertext only: each file is
-- encrypted by the app (AES-256-GCM, a key derived for this purpose, bound to account + file id)
-- before it is stored. Server-only like every WonderJobs table, and deleted with the account.
create table if not exists wonderjobs.resume_files (
  id text primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  filename text not null,
  mime text not null check (mime in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 3145728),
  sha256 text not null,
  ciphertext text not null,
  uploaded_at timestamptz not null default now()
);
create index if not exists resume_files_tenant_idx on wonderjobs.resume_files (tenant_id, uploaded_at desc);

alter table wonderjobs.resume_files enable row level security;
revoke all on wonderjobs.resume_files from anon, authenticated;
grant all on wonderjobs.resume_files to service_role;
`,
  },
  {
    name: "0011_lock_rls_auto_enable.sql",
    sql: `-- public.rls_auto_enable() is the SECURITY DEFINER function behind Supabase's "enable RLS on new
-- tables in public" event trigger (ensure_rls). It isn't WonderJobs code, and it stays: the event
-- trigger keeps working, because Postgres doesn't check EXECUTE when it fires an event trigger. But
-- nobody needs to call it, so anon, authenticated, service_role and PUBLIC lose EXECUTE (Supabase
-- security advisor: anon/authenticated_security_definer_function_executable). Projects without the
-- function skip this.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated, service_role;
  end if;
end
$$;
`,
  },
  {
    name: "0012_job_origins.sql",
    sql: `-- Where a posting found through a job board (Adzuna) actually lives: the site its link lands on. A shared
-- catalogue of public facts about public postings, keyed by the board's own ad id. It holds no tenant and
-- no user data on purpose, so a posting's origin is resolved once and reused for every candidate who sees
-- it instead of following the board's link again. Server-only like every WonderJobs table.
create table if not exists wonderjobs.job_origins (
  source_ref text primary key,
  origin_host text,
  final_url text,
  resolved_at timestamptz not null default now()
);

alter table wonderjobs.job_origins enable row level security;
revoke all on wonderjobs.job_origins from anon, authenticated;
grant all on wonderjobs.job_origins to service_role;
`,
  },
  {
    name: "0013_jobslake_search_cache.sql",
    sql: `-- JobsLake search cache: what each source returned for a search, reused by the next search that asks the
-- same source the same question instead of fetching it again (domain/jobslake/cache.ts). Platform-wide
-- like the warm pool: public postings only, keyed by a hash of (source, its config version, depth,
-- normalized query + places). No tenant, no user id and no raw query text are stored. Entries older than a
-- day are never served and are pruned. Server-only like every WonderJobs table.
create table if not exists wonderjobs.jobslake_search_cache (
  key text primary key,
  source_id text not null,
  depth text not null,
  jobs jsonb not null,
  retrieved integer not null,
  warnings jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null
);
create index if not exists jobslake_search_cache_fetched_idx on wonderjobs.jobslake_search_cache (fetched_at);

alter table wonderjobs.jobslake_search_cache enable row level security;
revoke all on wonderjobs.jobslake_search_cache from anon, authenticated;
grant all on wonderjobs.jobslake_search_cache to service_role;
`,
  },
  {
    name: "0014_jobslake_run_search.sql",
    sql: `-- What a JobsLake run searched for, so the admin Runs page can show it: the request's own words, its
-- places and how many phrasings ran (smart search). Admin-only like the rest of jobslake_runs; it holds
-- search terms, never a tenant or user id.
alter table wonderjobs.jobslake_runs add column if not exists search jsonb;
`,
  },
  {
    name: "0015_jobslake_api.sql",
    sql: `-- JobsLake API for developers: API keys, metered usage and pay-as-you-go billing (WJ-255).
-- Same rules as every WonderJobs table: server-only access with the service role, RLS on, nothing
-- granted to anon/authenticated, and every query filtered by owner_id (the tenant id) in application
-- code — RLS has no policies here and will not catch a missing filter.

-- API keys. Only a SHA-256 hash of each key is stored; the key itself is shown once, at creation.
create table if not exists wonderjobs.jobslake_api_keys (
  id text primary key,
  owner_id text not null references wonderjobs.tenants(id) on delete cascade,
  name text not null,
  prefix text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists jobslake_api_keys_owner_idx on wonderjobs.jobslake_api_keys (owner_id);

-- Units used per account per UTC day. reported_units = overage units already sent to Stripe for that day.
create table if not exists wonderjobs.jobslake_api_usage (
  owner_id text not null references wonderjobs.tenants(id) on delete cascade,
  day date not null,
  units integer not null default 0,
  reported_units integer not null default 0,
  primary key (owner_id, day)
);

-- Pay-as-you-go: the Stripe customer and metered subscription an account confirmed, and its status
-- as last read from Stripe. Anything but 'active' means the free allowance is a hard stop.
create table if not exists wonderjobs.jobslake_api_billing (
  owner_id text primary key references wonderjobs.tenants(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  status text not null default 'inactive' check (status in ('active', 'inactive')),
  enabled_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists jobslake_api_billing_status_idx on wonderjobs.jobslake_api_billing (status);

-- Meter atomically: add n units to the owner's day and return the month-to-date total including them.
create or replace function wonderjobs.jobslake_api_meter(owner text, d date, n integer)
returns integer
language plpgsql
set search_path = wonderjobs, pg_temp
as $$
declare
  total integer;
begin
  insert into wonderjobs.jobslake_api_usage as u (owner_id, day, units) values (owner, d, greatest(n, 0))
  on conflict (owner_id, day) do update set units = greatest(u.units + n, 0);
  select coalesce(sum(units), 0)::integer into total
    from wonderjobs.jobslake_api_usage
   where owner_id = owner and day >= date_trunc('month', d)::date and day <= d;
  return total;
end;
$$;

alter table wonderjobs.jobslake_api_keys enable row level security;
alter table wonderjobs.jobslake_api_usage enable row level security;
alter table wonderjobs.jobslake_api_billing enable row level security;
revoke all on wonderjobs.jobslake_api_keys, wonderjobs.jobslake_api_usage, wonderjobs.jobslake_api_billing from anon, authenticated;
grant all on wonderjobs.jobslake_api_keys, wonderjobs.jobslake_api_usage, wonderjobs.jobslake_api_billing to service_role;
revoke all on function wonderjobs.jobslake_api_meter(text, date, integer) from public, anon, authenticated;
grant execute on function wonderjobs.jobslake_api_meter(text, date, integer) to service_role;
`,
  },
  {
    name: "0016_due_schedules_occurrence.sql",
    sql: `-- The cron's "who has a due schedule" query, with the same "already took this occurrence" rule as
-- domain/workflow/schedule.ts (isDue / tookOccurrence). The old rule — "ran in the last 12 hours" —
-- skipped the next morning's run of any schedule set up or run after ~8 pm the evening before (found
-- 2026-10-09). An occurrence is taken only by a run at or after it minus the cron's early window (65 min),
-- and only while that run is fresh (12 h) — so a schedule left pointing at a past occurrence catches up.
create or replace function wonderjobs.due_schedule_tenants(p_now timestamptz, p_limit integer default 200)
returns table (tenant_id text)
language sql
stable
security definer
set search_path = wonderjobs, pg_temp
as $$
  select s.tenant_id
    from wonderjobs.app_state s
   where s.store = 'wj.workflow'
     and exists (
       select 1
         from jsonb_each(
                case when jsonb_typeof(s.state -> 'state' -> 'schedules') = 'object'
                     then s.state -> 'state' -> 'schedules'
                     else '{}'::jsonb end
              ) as e(key, value)
        where coalesce((e.value ->> 'enabled')::boolean, false)
          and e.value ->> 'trigger' = 'schedule'
          -- Guard the casts: one malformed timestamp must not fail the query for every other tenant.
          and e.value ->> 'nextRunAt' ~ '^\\d{4}-\\d{2}-\\d{2}T'
          and (e.value ->> 'nextRunAt')::timestamptz <= p_now
          and not (
            e.value ->> 'lastRunAt' ~ '^\\d{4}-\\d{2}-\\d{2}T'
            and (e.value ->> 'lastRunAt')::timestamptz >= (e.value ->> 'nextRunAt')::timestamptz - interval '65 minutes'
            and (e.value ->> 'lastRunAt')::timestamptz > p_now - interval '12 hours'
          )
     )
   order by s.updated_at desc
   limit p_limit;
$$;
revoke all on function wonderjobs.due_schedule_tenants(timestamptz, integer) from public, anon, authenticated;
grant execute on function wonderjobs.due_schedule_tenants(timestamptz, integer) to service_role;
`,
  },
  {
    name: "0017_jobslake_companies.sql",
    sql: `-- JobsLake company directory: each employer's domain and name as job sources reported them (or the host of
-- an apply link on the employer's own site), and its logo, fetched once and cached here. Platform-wide public
-- data like the warm pool: no tenant, no user. Logos are only fetched for companies recorded here.
create table if not exists wonderjobs.jobslake_companies (
  domain text primary key,
  name text not null,
  name_key text not null,
  sources text[] not null default '{}',
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  logo text,
  logo_type text,
  logo_from text,
  logo_checked_at timestamptz
);
create index if not exists jobslake_companies_name_idx on wonderjobs.jobslake_companies (name_key, last_seen_at desc);

alter table wonderjobs.jobslake_companies enable row level security;
revoke all on wonderjobs.jobslake_companies from anon, authenticated;
grant all on wonderjobs.jobslake_companies to service_role;
`,
  },
  {
    name: "0018_portal_connections.sql",
    sql: `-- Sign-in connections (WJ-316): the candidate's own accounts on employer application portals (Workday and the
-- like), used only by the cloud browser to sign in or create an account for one of their applications. The
-- password is AES-256-GCM ciphertext (server/secrets.ts); it is decrypted only on the app server, only to hand to
-- the cloud browser for that sign-in, and never returned to a client. One connection per (tenant, portal host).
create table if not exists wonderjobs.portal_connections (
  id text primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  host text not null,
  provider text,
  email text not null,
  ciphertext text not null,
  masked text not null,
  status text not null default 'active',
  created_by text not null default 'candidate',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  last_result text,
  unique (tenant_id, host)
);
create index if not exists portal_connections_tenant_idx on wonderjobs.portal_connections (tenant_id);

alter table wonderjobs.portal_connections enable row level security;
revoke all on wonderjobs.portal_connections from anon, authenticated;
grant all on wonderjobs.portal_connections to service_role;
`,
  },
  {
    name: "0019_job_origins_closed.sql",
    sql: `-- A board posting (Adzuna) found closed where it actually lives — the employer's page, reached through the
-- board's Apply link, said "not found" or "no longer available". Recorded once in the shared catalogue so
-- every candidate's search drops it, not just the one who opened it. Public facts only, no tenant.
alter table wonderjobs.job_origins add column if not exists closed_at timestamptz;
alter table wonderjobs.job_origins add column if not exists closed_reason text;
`,
  },
  {
    name: "0020_job_origins_check_note.sql",
    sql: `-- What the last check of a board posting saw, in a few words ("listing open · apply link → jobspire.in · closed",
-- "apply link refused (403)"), so whether a board's Apply link can be followed is visible without server logs.
-- Public facts about public postings only, like the rest of job_origins.
alter table wonderjobs.job_origins add column if not exists checked_at timestamptz;
alter table wonderjobs.job_origins add column if not exists check_note text;
`,
  },
  {
    name: "0021_jobslake_companies_open_jobs.sql",
    sql: `-- Company-level facts the daily refresh computes from JobsLake's own postings: how many of the company's
-- postings JobsLake saw in the last two weeks, and when that was counted. Public data, no tenant.
alter table wonderjobs.jobslake_companies add column if not exists open_jobs integer;
alter table wonderjobs.jobslake_companies add column if not exists counted_at timestamptz;
create index if not exists jobslake_companies_logo_idx on wonderjobs.jobslake_companies (logo_checked_at nulls first);
`,
  },
  {
    name: "0022_performance.sql",
    sql: `-- Performance (owner, 2026-10-19).
--
-- 1. A JobsLake opportunity found by a WonderJobs job id (data @> {"sourceRecords":[{"legacyJobId":…}]})
--    scanned every row's JSON (~400 ms each). A GIN index over the document answers containment directly.
create index if not exists jobslake_opportunities_data_gin on wonderjobs.jobslake_opportunities using gin (data jsonb_path_ops);

-- 2. Saving a candidate's state rewrote every store sent, even when unchanged, and bumped the tenant's
--    last_seen_at on every save (~40 ms a call, thousands of calls). Now an unchanged store is left as it
--    is (its current version is returned), and last_seen_at moves at most every five minutes. Same inputs,
--    same result shape, still one tenant's rows only.
create or replace function wonderjobs.put_state(p_tenant text, p_docs jsonb)
returns jsonb
language plpgsql
security definer
set search_path = wonderjobs, pg_temp
as $$
declare
  result jsonb := '{}'::jsonb;
  k text;
  v jsonb;
  ver integer;
  at timestamptz;
  ts timestamptz := now();
begin
  insert into wonderjobs.tenants (id, last_seen_at) values (p_tenant, ts)
    on conflict (id) do update set last_seen_at = excluded.last_seen_at
    where wonderjobs.tenants.last_seen_at < ts - interval '5 minutes';
  for k, v in select key, value from jsonb_each(p_docs) loop
    ver := null;
    insert into wonderjobs.app_state (tenant_id, store, state, version, updated_at)
      values (p_tenant, k, v, 1, ts)
      on conflict (tenant_id, store) do update
        set state = excluded.state, version = wonderjobs.app_state.version + 1, updated_at = ts
        where wonderjobs.app_state.state is distinct from excluded.state
      returning version, updated_at into ver, at;
    if ver is null then
      select s.version, s.updated_at into ver, at from wonderjobs.app_state s where s.tenant_id = p_tenant and s.store = k;
    end if;
    result := result || jsonb_build_object(k, jsonb_build_object('version', ver, 'updatedAt', at));
  end loop;
  return result;
end $$;

revoke all on function wonderjobs.put_state(text, jsonb) from public, anon, authenticated;
grant execute on function wonderjobs.put_state(text, jsonb) to service_role;
`,
  },
  {
    name: "0023_hiring.sql",
    sql: `-- Employers and recruiters (owner, 2026-10-20). A hiring workspace (organization) has members in one role
-- each (owner, hiring_manager, recruiter); what a role may do is decided in application code
-- (domain/org/permissions.ts) and checked on the server for every request. As everywhere in this schema,
-- RLS is on with no policies and only the service role can reach these tables, so every query names the
-- organization or tenant it is scoped to.

create table if not exists wonderjobs.hiring_orgs (
  id text primary key,
  name text not null,
  website text,
  verified boolean not null default false,
  created_by text not null references wonderjobs.tenants(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists wonderjobs.hiring_members (
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  role text not null check (role in ('owner', 'hiring_manager', 'recruiter')),
  email text,
  name text,
  joined_at timestamptz not null default now(),
  primary key (org_id, tenant_id)
);
create index if not exists hiring_members_tenant_idx on wonderjobs.hiring_members (tenant_id);

create table if not exists wonderjobs.hiring_invites (
  id text primary key,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  email text not null,
  role text not null check (role in ('owner', 'hiring_manager', 'recruiter')),
  invited_by text not null,
  created_at timestamptz not null default now(),
  unique (org_id, email)
);
create index if not exists hiring_invites_email_idx on wonderjobs.hiring_invites (email);

create table if not exists wonderjobs.employer_jobs (
  id text primary key,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  title text not null,
  location text not null,
  work_mode text not null,
  job_type text,
  salary_min integer,
  salary_max integer,
  currency text not null default 'INR',
  description text not null,
  skills jsonb not null default '[]'::jsonb,
  apply_url text not null,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists employer_jobs_org_idx on wonderjobs.employer_jobs (org_id);
create index if not exists employer_jobs_status_idx on wonderjobs.employer_jobs (status, updated_at desc);

-- What a job seeker chose to show recruiters. A row exists only while they are open to recruiters;
-- turning it off deletes it.
create table if not exists wonderjobs.talent_profiles (
  tenant_id text primary key references wonderjobs.tenants(id) on delete cascade,
  display_name text not null,
  headline text not null default '',
  seniority text not null default '',
  years_experience integer not null default 0,
  skills jsonb not null default '[]'::jsonb,
  locations jsonb not null default '[]'::jsonb,
  work_modes jsonb not null default '[]'::jsonb,
  summary text not null default '',
  updated_at timestamptz not null default now()
);
create index if not exists talent_profiles_updated_idx on wonderjobs.talent_profiles (updated_at desc);

create table if not exists wonderjobs.hiring_shortlist (
  id text primary key,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  candidate_tenant text not null references wonderjobs.tenants(id) on delete cascade,
  job_id text,
  note text not null default '',
  status text not null default 'shortlisted' check (status in ('shortlisted', 'reported', 'interview', 'passed')),
  added_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, candidate_tenant, job_id)
);
create index if not exists hiring_shortlist_org_idx on wonderjobs.hiring_shortlist (org_id);

create table if not exists wonderjobs.hiring_conversations (
  id text primary key,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  candidate_tenant text not null references wonderjobs.tenants(id) on delete cascade,
  job_id text,
  status text not null default 'open' check (status in ('open', 'declined', 'blocked')),
  started_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, candidate_tenant)
);
create index if not exists hiring_conversations_org_idx on wonderjobs.hiring_conversations (org_id, updated_at desc);
create index if not exists hiring_conversations_candidate_idx on wonderjobs.hiring_conversations (candidate_tenant, updated_at desc);

create table if not exists wonderjobs.hiring_messages (
  id text primary key,
  conversation_id text not null references wonderjobs.hiring_conversations(id) on delete cascade,
  sender_tenant text not null,
  side text not null check (side in ('org', 'candidate')),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists hiring_messages_conversation_idx on wonderjobs.hiring_messages (conversation_id, created_at);

alter table wonderjobs.hiring_orgs enable row level security;
alter table wonderjobs.hiring_members enable row level security;
alter table wonderjobs.hiring_invites enable row level security;
alter table wonderjobs.employer_jobs enable row level security;
alter table wonderjobs.talent_profiles enable row level security;
alter table wonderjobs.hiring_shortlist enable row level security;
alter table wonderjobs.hiring_conversations enable row level security;
alter table wonderjobs.hiring_messages enable row level security;
revoke all on wonderjobs.hiring_orgs, wonderjobs.hiring_members, wonderjobs.hiring_invites, wonderjobs.employer_jobs, wonderjobs.talent_profiles, wonderjobs.hiring_shortlist, wonderjobs.hiring_conversations, wonderjobs.hiring_messages from anon, authenticated;
grant all on wonderjobs.hiring_orgs, wonderjobs.hiring_members, wonderjobs.hiring_invites, wonderjobs.employer_jobs, wonderjobs.talent_profiles, wonderjobs.hiring_shortlist, wonderjobs.hiring_conversations, wonderjobs.hiring_messages to service_role;
`,
  },
  {
    name: "0024_career_sites.sql",
    sql: `-- Career sites and applications (owner, 2026-10-21). A hiring workspace can publish its jobs on any number of
-- outside career pages (WonderID's landing page first, other apps later). Each career site has its own secret
-- key, stored only as a SHA-256 hash; the site's server sends it to /api/careers/v1/* to list the jobs linked to
-- it and to submit applications. WonderJobs stores and runs the applications: emails to the applicant and the
-- hiring team, reminders when nobody acts, and an email to the applicant on every decision.
-- As everywhere in this schema, RLS is on with no policies and only the service role can reach these tables,
-- so every query names the organization, site or application it is scoped to.

create table if not exists wonderjobs.career_sites (
  id text primary key,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  name text not null,
  -- The careers page's own address; links in emails are built from it ({public_url}/{job}, {public_url}/status?t=…).
  public_url text not null,
  key_hash text not null unique,
  key_hint text not null,
  created_by text not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists career_sites_org_idx on wonderjobs.career_sites (org_id);

create table if not exists wonderjobs.career_site_jobs (
  site_id text not null references wonderjobs.career_sites(id) on delete cascade,
  job_id text not null references wonderjobs.employer_jobs(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  added_by text not null,
  added_at timestamptz not null default now(),
  primary key (site_id, job_id)
);
create index if not exists career_site_jobs_job_idx on wonderjobs.career_site_jobs (job_id);
create index if not exists career_site_jobs_org_idx on wonderjobs.career_site_jobs (org_id);

create table if not exists wonderjobs.job_applications (
  id text primary key,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  job_id text not null references wonderjobs.employer_jobs(id) on delete cascade,
  site_id text references wonderjobs.career_sites(id) on delete set null,
  name text not null,
  email text not null,
  phone text,
  location text,
  linkedin_url text,
  resume_url text,
  cover_note text not null default '',
  status text not null default 'new' check (status in ('new', 'reviewing', 'interview', 'offer', 'hired', 'rejected', 'withdrawn')),
  -- The applicant's status link carries a random token; only its hash is kept.
  status_token_hash text not null unique,
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- When the company last acted on it (or when it came in); reminders count from here.
  last_action_at timestamptz not null default now(),
  reminders_sent integer not null default 0,
  last_reminded_at timestamptz,
  unique (job_id, email)
);
create index if not exists job_applications_org_idx on wonderjobs.job_applications (org_id, created_at desc);
create index if not exists job_applications_site_idx on wonderjobs.job_applications (site_id);
create index if not exists job_applications_waiting_idx on wonderjobs.job_applications (status, last_action_at) where status in ('new', 'reviewing');

-- Append-only history of each application: submitted, every decision, every email and reminder, and its outcome.
create table if not exists wonderjobs.job_application_events (
  id bigint generated always as identity primary key,
  application_id text not null references wonderjobs.job_applications(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  event text not null,
  actor text,
  detail text,
  at timestamptz not null default now()
);
create index if not exists job_application_events_app_idx on wonderjobs.job_application_events (application_id, at);
create index if not exists job_application_events_org_idx on wonderjobs.job_application_events (org_id);

alter table wonderjobs.career_sites enable row level security;
alter table wonderjobs.career_site_jobs enable row level security;
alter table wonderjobs.job_applications enable row level security;
alter table wonderjobs.job_application_events enable row level security;
revoke all on wonderjobs.career_sites, wonderjobs.career_site_jobs, wonderjobs.job_applications, wonderjobs.job_application_events from anon, authenticated;
grant all on wonderjobs.career_sites, wonderjobs.career_site_jobs, wonderjobs.job_applications, wonderjobs.job_application_events to service_role;
`,
  },
  {
    name: "0025_career_site_settings.sql",
    sql: `-- Career site settings (owner, 2026-10-21). Each career site names where its applications are emailed (one or
-- more addresses; new applications and reminders go there) and how long its applications are kept before they
-- are deleted, as DPDP and GDPR require (storage limitation). A daily job deletes applications whose last
-- update is older than the site's period; their history goes with them (foreign-key cascade).
-- A site may also be hosted by WonderJobs, for companies that can't change their own website: its short name
-- (slug) gives it the address https://jobs.wonderapps.biz/careers/<slug>, where WonderJobs shows its jobs, the
-- apply form and applicants' status pages. A site without a slug is integrated in the company's own code.
-- Additive: three columns and two indexes. Existing sites get the settings when an Owner edits them.

alter table wonderjobs.career_sites add column if not exists notify_emails text check (notify_emails is null or char_length(notify_emails) <= 500);
alter table wonderjobs.career_sites add column if not exists retention_months integer check (retention_months is null or retention_months between 1 and 60);

alter table wonderjobs.career_sites add column if not exists slug text check (slug is null or slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$');
create unique index if not exists career_sites_slug_idx on wonderjobs.career_sites (slug) where slug is not null and revoked_at is null;

create index if not exists job_applications_site_updated_idx on wonderjobs.job_applications (site_id, updated_at);
`,
  },
  {
    name: "0026_easy_apply.sql",
    sql: `-- Easy Apply on WonderJobs listings (owner, 2026-10-23). A job a company posts in its WonderJobs hiring workspace
-- can be applied to from inside WonderJobs: on the candidate's press, their name, email, phone, location, LinkedIn,
-- an optional note and a copy of the résumé file they chose go straight into the company's applications — no
-- career site in between (site_id stays null; via says where it came from). The résumé copy is the company's
-- from then on, encrypted like every résumé file (AES-256-GCM, bound to the organization and the application),
-- readable only through the workspace's own permission check, and deleted with the application (cascade).
-- Additive: one column, one table, two indexes.

alter table wonderjobs.job_applications add column if not exists via text not null default 'site' check (via in ('site', 'wonderjobs'));

create table if not exists wonderjobs.job_application_files (
  application_id text primary key references wonderjobs.job_applications(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  filename text not null check (char_length(filename) <= 200),
  mime text not null check (char_length(mime) <= 120),
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists job_application_files_org_idx on wonderjobs.job_application_files (org_id);

alter table wonderjobs.job_application_files enable row level security;
revoke all on wonderjobs.job_application_files from anon, authenticated;
grant all on wonderjobs.job_application_files to service_role;
`,
  },
  {
    name: "0027_jobslake_company_facts.sql",
    sql: `-- JobsLake company facts (owner, 2026-10-24). The company directory gains what free, authentic sources say about
-- each employer, every value with its source:
--   facts       — size, industry, HQ country, founded year, funding stage, stock ticker, as TheirStack's job data
--                 reports them ({ ..., "from": "TheirStack" }); facts_at is when they were last seen.
--   new_jobs_7d — its postings first published in the last 7 days, counted by the daily refresh (open_jobs is the
--                 last two weeks').
--   h1b         — its certified H-1B labour condition applications in the latest US Department of Labor
--                 disclosure file ({ "filings", "medianWage", "fiscalYear", "through" }), matched by company name.
-- jobslake_h1b_employers holds that file's per-employer totals, loaded quarterly by the "H-1B data" workflow.
-- Platform-wide public data: no tenant, service role only.
alter table wonderjobs.jobslake_companies add column if not exists facts jsonb;
alter table wonderjobs.jobslake_companies add column if not exists facts_at timestamptz;
alter table wonderjobs.jobslake_companies add column if not exists new_jobs_7d integer;
alter table wonderjobs.jobslake_companies add column if not exists h1b jsonb;

create table if not exists wonderjobs.jobslake_h1b_employers (
  name_key text primary key,
  name text not null,
  filings integer not null,
  median_wage integer,
  fiscal_year integer not null,
  through text not null,
  loaded_at timestamptz not null default now()
);

alter table wonderjobs.jobslake_h1b_employers enable row level security;
revoke all on wonderjobs.jobslake_h1b_employers from anon, authenticated;
grant all on wonderjobs.jobslake_h1b_employers to service_role;
`,
  },
  {
    name: "0028_jobslake_company_wikidata.sql",
    sql: `-- Company facts from Wikidata (owner, 2026-10-24): employees (with their year), founded, headquarters, industry,
-- stock listing and revenue, for companies whose official website on Wikidata is the domain JobsLake recorded.
-- Filled by the daily company refresh; wikidata_at is when it was last looked for ({} when Wikidata has none).
alter table wonderjobs.jobslake_companies add column if not exists wikidata jsonb;
alter table wonderjobs.jobslake_companies add column if not exists wikidata_at timestamptz;
create index if not exists jobslake_companies_wikidata_idx on wonderjobs.jobslake_companies (wikidata_at nulls first);
`,
  },
  {
    name: "0029_jobslake_company_dedupe.sql",
    sql: `-- One home for each piece of company data (owner, 2026-10-24: no duplication in JobsLake). H-1B totals live only
-- in jobslake_h1b_employers (keyed by company-name key) and are read from there, so the copy on each company goes.
-- Company facts live only on jobslake_companies (per source: facts = TheirStack, wikidata = Wikidata), never on
-- postings; postings reference their company by employer domain.
alter table wonderjobs.jobslake_companies drop column if exists h1b;
`,
  },
  {
    name: "0030_jobslake_company_ratings.sql",
    sql: `-- Company ratings from Explorium (owner, 2026-10-24): the employee-review rating each company has (overall, the
-- category ratings, how many reviews), fetched by an admin-run job on JobsLake → Company ratings.
--   jobslake_companies.ratings    — the rating as Explorium reported it (null: looked up, none found)
--   jobslake_companies.ratings_at — when it was last looked up (null: never); rechecked after 90 days
--   jobslake_rating_keys          — the Explorium API keys the job spends, in the order they were added; each is
--                                   encrypted (AES-256-GCM), masked on read, and deleted when it runs out of credits.
-- Platform-wide data: no tenant, service role only.
alter table wonderjobs.jobslake_companies add column if not exists ratings jsonb;
alter table wonderjobs.jobslake_companies add column if not exists ratings_at timestamptz;
create index if not exists jobslake_companies_ratings_idx on wonderjobs.jobslake_companies (ratings_at nulls first);

create table if not exists wonderjobs.jobslake_rating_keys (
  id text primary key,
  label text not null default '',
  ciphertext text not null,
  masked text not null,
  added_at timestamptz not null default now(),
  last_used_at timestamptz,
  credits_left integer,
  credits_checked_at timestamptz
);

alter table wonderjobs.jobslake_rating_keys enable row level security;
revoke all on wonderjobs.jobslake_rating_keys from anon, authenticated;
grant all on wonderjobs.jobslake_rating_keys to service_role;
`,
  },
  {
    name: "0031_hiring_screening_reviews.sql",
    sql: `-- Hiring, structured (owner, 2026-10-28): screening questions on a job, the answers and Career Profile summary an
-- Easy Apply applicant sends, and the hiring team's scorecards and notes on an application.
--   employer_jobs.screening        — up to 5 questions ({id, kind, prompt, required, mustHave?}); [] when none
--   job_applications.answers       — the applicant's answers, by question id (null: the job asked none)
--   job_applications.profile       — what an Easy Apply applicant shared: headline, skills, years of experience
--   job_application_reviews        — one row per scorecard or note; private to the workspace, never sent to the applicant
-- Every read and write filters by org_id after the role check (server/careers.ts, domain/org/permissions.ts).
alter table wonderjobs.employer_jobs add column if not exists screening jsonb not null default '[]'::jsonb;
alter table wonderjobs.job_applications add column if not exists answers jsonb;
alter table wonderjobs.job_applications add column if not exists profile jsonb;

create table if not exists wonderjobs.job_application_reviews (
  id text primary key,
  application_id text not null references wonderjobs.job_applications(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  author_tenant text not null,
  author_name text not null default '',
  recommendation text check (recommendation in ('strong_no', 'no', 'yes', 'strong_yes')),
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists job_application_reviews_app_idx on wonderjobs.job_application_reviews (org_id, application_id, created_at);

alter table wonderjobs.job_application_reviews enable row level security;
revoke all on wonderjobs.job_application_reviews from anon, authenticated;
grant all on wonderjobs.job_application_reviews to service_role;
`,
  },
  {
    name: "0032_internship_terms.sql",
    sql: `-- Internships (WJ-413, WonderStar's first module beyond Jobs): an internship's own terms on a company's posting.
--   employer_jobs.internship — {durationMonths?, startsOn?} for job_type 'internship'; null otherwise
--     (domain/org/internship.ts::cleanInternship). The stipend stays in salary_min/max, per year like every salary.
-- Read and written only through server/hiring.ts after the role check, filtered by org_id; no new filter, so no index.
alter table wonderjobs.employer_jobs add column if not exists internship jsonb;
`,
  },
  {
    name: "0033_application_applicant_tenant.sql",
    sql: `-- Interview invitations reach the app (owner, 2026-10-28): an Easy Apply application keeps the applicant's own account,
-- so a company's decision also lands in their bell and as a push (server/careers.ts::decide → notifications/deliver.ts).
--   job_applications.applicant_tenant — the applicant's tenant id for via = 'wonderjobs'; null for career-site applications.
-- Written once at Easy Apply from the session; read only inside decide after the role check. No new filter, so no index.
alter table wonderjobs.job_applications add column if not exists applicant_tenant text;
`,
  },
  {
    name: "0034_jobslake_modules.sql",
    sql: `-- WonderStar (WJ-415): JobsLake keeps one dataset per module (docs/WONDERSTAR_PLATFORM.md section 8, step 4).
--   jobslake_sources.module and jobslake_opportunities.module name the module a source feeds and a posting belongs to.
--   Every existing row is Jobs' (the default), so Jobs reads and writes exactly what it did before.
--   server/jobslake/store.ts filters every read by module (default 'jobs'); another module's warm-pool rows are keyed
--   module:id (opportunityRowId), so they can never overwrite a Jobs row.
-- Additive only. Server-only like every JobsLake table (RLS on, no policies, service role).
alter table wonderjobs.jobslake_sources add column if not exists module text not null default 'jobs';
alter table wonderjobs.jobslake_opportunities add column if not exists module text not null default 'jobs';
create index if not exists jobslake_sources_module_idx on wonderjobs.jobslake_sources (module);
create index if not exists jobslake_opportunities_module_observed_idx on wonderjobs.jobslake_opportunities (module, last_observed_at desc);
`,
  },
  {
    name: "0035_module_listings_responses.sql",
    sql: `-- WonderStar Internships (WJ-418): the platform's listings and responses (docs/WONDERSTAR_PLATFORM.md section 5),
-- module-keyed, so a module's postings and applications live apart from Jobs' employer_jobs and job_applications.
--   listings — a company's posting in one module (today: internships), posted from its hiring workspace. attrs holds the
--     module's own terms (internships: stipend a month, duration, start date, apply-by date, part or full time),
--     validated by modules/internships/domain.ts::cleanPosting. Read and written only through server/internships/*
--     after the role check (domain/org/permissions.ts::can), filtered by org_id and module; open listings are the one
--     cross-tenant read (they are public postings).
--   responses — a person's response to a listing (an internship application): the student profile they confirmed,
--     their account email and tenant, one per listing and email. The applicant reads only their own (responder_tenant);
--     the company reads its own (org_id) after applications.view.
--   response_events — append-only history and audit of each response.
--   response_files — the résumé sent with a response, encrypted per workspace like job_application_files.
-- Additive only. RLS on with no policies, service role only, like every hiring table.
create table if not exists wonderjobs.listings (
  id text primary key,
  module text not null,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  title text not null check (char_length(title) <= 160),
  description text not null,
  location text not null default '',
  work_mode text not null check (work_mode in ('remote', 'hybrid', 'onsite')),
  skills jsonb not null default '[]'::jsonb,
  attrs jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listings_org_module_idx on wonderjobs.listings (org_id, module, updated_at desc);
create index if not exists listings_module_status_idx on wonderjobs.listings (module, status, updated_at desc);

create table if not exists wonderjobs.responses (
  id text primary key,
  module text not null,
  listing_id text not null references wonderjobs.listings(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  responder_tenant text not null,
  email text not null,
  name text not null,
  status text not null check (status in ('applied', 'shortlisted', 'offer', 'accepted', 'closed', 'withdrawn')),
  profile jsonb not null default '{}'::jsonb,
  cover_note text not null default '',
  consent_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (listing_id, email)
);
create index if not exists responses_org_module_idx on wonderjobs.responses (org_id, module, created_at desc);
create index if not exists responses_responder_module_idx on wonderjobs.responses (responder_tenant, module, created_at desc);

create table if not exists wonderjobs.response_events (
  id bigint generated always as identity primary key,
  response_id text not null references wonderjobs.responses(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  event text not null,
  actor text,
  detail text,
  at timestamptz not null default now()
);
create index if not exists response_events_response_idx on wonderjobs.response_events (response_id, at);
create index if not exists response_events_org_idx on wonderjobs.response_events (org_id);

create table if not exists wonderjobs.response_files (
  response_id text primary key references wonderjobs.responses(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  filename text not null check (char_length(filename) <= 200),
  mime text not null check (char_length(mime) <= 120),
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists response_files_org_idx on wonderjobs.response_files (org_id);

alter table wonderjobs.listings enable row level security;
alter table wonderjobs.responses enable row level security;
alter table wonderjobs.response_events enable row level security;
alter table wonderjobs.response_files enable row level security;
revoke all on wonderjobs.listings, wonderjobs.responses, wonderjobs.response_events, wonderjobs.response_files from anon, authenticated;
grant all on wonderjobs.listings, wonderjobs.responses, wonderjobs.response_events, wonderjobs.response_files to service_role;
`,
  },
  {
    name: "0036_teaching_bookings.sql",
    sql: `-- WonderStar Teaching (WJ-420): teaching roles and applications use the platform listings/responses tables
-- (module = 'teaching'); a teaching application moves applied, demo_class, appointed or closed, so the responses
-- status check widens to the union of both modules' states (every existing value stays allowed).
--   bookings — a demo class (docs/WONDERSTAR_PLATFORM.md section 5): the school proposes a time on an application, the
--     teacher confirms or declines, the school marks it held or cancels it. Read and written only through
--     server/teaching/* after the role check (domain/org/permissions.ts::can) filtered by org_id and module, or by the
--     teacher's own tenant (responder_tenant) and module.
-- Additive only. RLS on with no policies, service role only, like every hiring table.
alter table wonderjobs.responses drop constraint if exists responses_status_check;
alter table wonderjobs.responses add constraint responses_status_check check (status in ('applied', 'shortlisted', 'offer', 'accepted', 'closed', 'withdrawn', 'demo_class', 'appointed'));

create table if not exists wonderjobs.bookings (
  id text primary key,
  module text not null,
  response_id text not null references wonderjobs.responses(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  responder_tenant text not null,
  starts_at timestamptz not null,
  duration_min integer not null check (duration_min between 15 and 180),
  mode text not null check (mode in ('online', 'in_person')),
  location text not null default '',
  note text not null default '',
  status text not null check (status in ('proposed', 'confirmed', 'declined', 'cancelled', 'held')),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookings_response_idx on wonderjobs.bookings (response_id, starts_at);
create index if not exists bookings_org_module_idx on wonderjobs.bookings (org_id, module, starts_at);
create index if not exists bookings_responder_module_idx on wonderjobs.bookings (responder_tenant, module, starts_at);

alter table wonderjobs.bookings enable row level security;
revoke all on wonderjobs.bookings from anon, authenticated;
grant all on wonderjobs.bookings to service_role;
`,
  },
  {
    name: "0037_teaching_demo_requests.sql",
    sql: `-- WonderWorks Teaching (WJ-436): demo-class bookings, the flow the owner approved (2026-10-30): the school offers times
-- ('proposed'), the teacher requests one ('requested', the teacher's own press, gated by teaching.book_demo), the school
-- confirms or declines it, then marks it held or cancels it.
--   bookings.status — adds 'requested' to 0036's set.
--   bookings.idempotency_key — the teacher's request, demo:{response_id}:{tenant}; unique, so a retry never repeats it.
--   bookings_one_live_idx — at most one requested or confirmed demo class per application: a second request is refused.
-- Read and written only through server/teaching/bookings.ts after the role check (domain/org/permissions.ts::can),
-- filtered by org_id and module, or by the teacher's own tenant (responder_tenant) and module. The existing indexes cover
-- those filters. Additive only: no existing row changes (the table is empty).
alter table wonderjobs.bookings drop constraint if exists bookings_status_check;
alter table wonderjobs.bookings add constraint bookings_status_check check (status in ('proposed', 'requested', 'confirmed', 'declined', 'cancelled', 'held'));
alter table wonderjobs.bookings add column if not exists idempotency_key text;
create unique index if not exists bookings_idempotency_key_idx on wonderjobs.bookings (idempotency_key) where idempotency_key is not null;
create unique index if not exists bookings_one_live_idx on wonderjobs.bookings (response_id) where status in ('requested', 'confirmed');
`,
  },
  {
    name: "0038_services_quotes.sql",
    sql: `-- WonderWorks Talent & Services (WJ-441): quote requests and bookings, in the platform's module-keyed responses table
-- (module = 'services'). A client requests a quote ('requested'); the pro quotes ('quoted') or declines ('declined');
-- the client accepts it, which books the job ('booked'), or cancels ('cancelled'); the pro marks it done ('done').
--   responses.status — adds the services states to 0036's set (every existing value stays allowed).
--   responses.deal — the quote, the booking, both sides' paid marks, the review and a reported problem (jsonb, '{}' for
--     every other module). WonderWorks holds no money: "paid" is each side's own mark.
--   responses_listing_id_email_key — Jobs-style "once per listing and email" stays exactly as it is for every other
--     module (responses_once_idx); a service can be booked again once the last job ended, so for module = 'services' at
--     most one live request (requested, quoted or booked) per listing and email (responses_services_live_idx).
-- Read and written only through server/services/requests.ts: the pro's side after the role check
-- (domain/org/permissions.ts::can), filtered by org_id and module; the client's by their own tenant (responder_tenant)
-- and module; reviews (public, like the listing) by listing_id and module. Every existing row keeps its status and
-- constraint; the existing indexes cover those filters.
alter table wonderjobs.responses drop constraint if exists responses_status_check;
alter table wonderjobs.responses add constraint responses_status_check check (status in ('applied', 'shortlisted', 'offer', 'accepted', 'closed', 'withdrawn', 'demo_class', 'appointed', 'requested', 'quoted', 'booked', 'done', 'declined', 'cancelled'));
alter table wonderjobs.responses add column if not exists deal jsonb not null default '{}'::jsonb;
create unique index if not exists responses_once_idx on wonderjobs.responses (listing_id, email) where module <> 'services';
create unique index if not exists responses_services_live_idx on wonderjobs.responses (listing_id, email) where module = 'services' and status in ('requested', 'quoted', 'booked');
alter table wonderjobs.responses drop constraint if exists responses_listing_id_email_key;
`,
  },
  {
    name: "0039_therapists_sessions.sql",
    sql: `-- WonderWorks Therapists (WJ-443): session requests, in the platform's module-keyed responses table
-- (module = 'therapists'). A client requests a session ('requested': how they'd meet, a day and a time of day, an
-- optional phone; no notes and no reason for seeking therapy); the practitioner confirms a time ('confirmed') or
-- declines ('declined'); either side cancels ('cancelled'); the practitioner marks it held ('held').
--   responses.status — adds 'confirmed' and 'held' to 0038's set (every existing value stays allowed).
--   responses_once_idx — Jobs-style "once per listing and email" stays as it is for every module except Talent &
--     Services and Therapists; therapy is repeated, so for module = 'therapists' at most one live request (requested or
--     confirmed) per listing and email (responses_therapists_live_idx). Services keeps responses_services_live_idx.
-- Read and written only through server/therapists/sessions.ts: the practitioner's side after the role check
-- (domain/org/permissions.ts::can), filtered by org_id and module; the client's by their own tenant (responder_tenant)
-- and module. Every existing row keeps its status; the existing indexes cover those filters.
alter table wonderjobs.responses drop constraint if exists responses_status_check;
alter table wonderjobs.responses add constraint responses_status_check check (status in ('applied', 'shortlisted', 'offer', 'accepted', 'closed', 'withdrawn', 'demo_class', 'appointed', 'requested', 'quoted', 'booked', 'done', 'declined', 'cancelled', 'confirmed', 'held'));
drop index if exists wonderjobs.responses_once_idx;
create unique index if not exists responses_once_idx on wonderjobs.responses (listing_id, email) where module not in ('services', 'therapists');
create unique index if not exists responses_therapists_live_idx on wonderjobs.responses (listing_id, email) where module = 'therapists' and status in ('requested', 'confirmed');
`,
  },
  {
    name: "0040_cofounders.sql",
    sql: `-- WonderWorks Co-founders: founder profiles, teams of founders, the connections between them and their messages.
-- People are the listings, so these tables are the module's own (none is shared with Jobs or another module).
--   cofounder_profiles — one per person (tenant_id). public_id is the opaque id Find shows (cfp_…), never the account id.
--     tiers says, field by field, who sees it: everyone, mutual connections only, or hidden. The headline is always
--     public; the name is revealed only at mutual interest; contact details are not stored here at all (the account's
--     email is shared only when the person presses Share contact). The profile is found only while open.
--   cofounder_teams — a startup with one or more founders (id is the opaque cft_… id). Public while open.
--   cofounder_team_members — who is on a team: role 'founder' (runs it) or 'member' (joined; can message and leave).
--   cofounder_connections — a pair (person ↔ person) or a join (person ↔ team). approvals are the tenants who agreed
--     to connect (the initiator counts), build_marks those who agreed to build together, shared those who shared
--     contact. At most one live connection per pair or per person and team (key, cofounder_connections_live_idx).
--   cofounder_messages — a connection's thread, readable by the people on its two sides once interest is mutual.
--   cofounder_blocks — a person blocks a person or a team; it hides both from each other and closes live connections.
--   cofounder_reports — a person reports a person, a team or a message, for the platform admins' review.
-- Read and written only through server/cofounders/*: every query filters by the caller's own tenant, or by a team after
-- checking the caller's membership (modules/cofounders/domain.ts::teamMay). Open profiles and teams are the two
-- cross-tenant reads, and they return only the public fields. RLS on with no policies, service role only, like every
-- hiring table. Additive only.
create table if not exists wonderjobs.cofounder_profiles (
  tenant_id text primary key,
  public_id text not null unique,
  name text not null check (char_length(name) <= 80),
  headline text not null check (char_length(headline) <= 80),
  role text check (role in ('Tech', 'Business')),
  skills jsonb not null default '[]'::jsonb,
  commitment text check (commitment in ('Full time', 'Part time', 'Weekends')),
  location text not null default '',
  idea_state text not null default 'open' check (idea_state in ('idea', 'open')),
  idea text not null default '',
  about text not null default '',
  looking_for text not null default '',
  equity text not null default '',
  tiers jsonb not null default '{}'::jsonb,
  open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cofounder_profiles_open_idx on wonderjobs.cofounder_profiles (open, updated_at desc);

create table if not exists wonderjobs.cofounder_teams (
  id text primary key,
  name text not null check (char_length(name) <= 80),
  idea text not null,
  description text not null default '',
  stage text not null check (stage in ('Idea', 'Prototype', 'Launched', 'Revenue')),
  open_roles jsonb not null default '[]'::jsonb,
  commitment text check (commitment in ('Full time', 'Part time', 'Weekends')),
  equity text not null default '',
  location text not null default '',
  decision text not null default 'any' check (decision in ('any', 'all')),
  open boolean not null default false,
  closed boolean not null default false,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cofounder_teams_open_idx on wonderjobs.cofounder_teams (open, updated_at desc);

create table if not exists wonderjobs.cofounder_team_members (
  team_id text not null references wonderjobs.cofounder_teams(id) on delete cascade,
  tenant_id text not null,
  role text not null check (role in ('founder', 'member')),
  joined_at timestamptz not null default now(),
  primary key (team_id, tenant_id)
);
create index if not exists cofounder_team_members_tenant_idx on wonderjobs.cofounder_team_members (tenant_id);

create table if not exists wonderjobs.cofounder_connections (
  id text primary key,
  key text not null,
  kind text not null check (kind in ('pair', 'join')),
  initiator text not null,
  person_tenant text not null,
  other_tenant text,
  team_id text references wonderjobs.cofounder_teams(id) on delete cascade,
  status text not null check (status in ('interested', 'mutual', 'talking', 'building', 'passed')),
  approvals jsonb not null default '[]'::jsonb,
  build_marks jsonb not null default '[]'::jsonb,
  shared jsonb not null default '[]'::jsonb,
  end_reason text check (end_reason in ('declined', 'passed', 'left', 'closed', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists cofounder_connections_live_idx on wonderjobs.cofounder_connections (key) where status <> 'passed';
create index if not exists cofounder_connections_person_idx on wonderjobs.cofounder_connections (person_tenant, updated_at desc);
create index if not exists cofounder_connections_other_idx on wonderjobs.cofounder_connections (other_tenant, updated_at desc);
create index if not exists cofounder_connections_team_idx on wonderjobs.cofounder_connections (team_id, updated_at desc);

create table if not exists wonderjobs.cofounder_messages (
  id text primary key,
  connection_id text not null references wonderjobs.cofounder_connections(id) on delete cascade,
  sender_tenant text not null,
  body text not null check (char_length(body) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists cofounder_messages_connection_idx on wonderjobs.cofounder_messages (connection_id, created_at);

create table if not exists wonderjobs.cofounder_blocks (
  blocker_tenant text not null,
  kind text not null check (kind in ('person', 'team')),
  blocked_id text not null,
  created_at timestamptz not null default now(),
  primary key (blocker_tenant, kind, blocked_id)
);
create index if not exists cofounder_blocks_blocked_idx on wonderjobs.cofounder_blocks (kind, blocked_id);

create table if not exists wonderjobs.cofounder_reports (
  id text primary key,
  reporter_tenant text not null,
  subject_kind text not null check (subject_kind in ('person', 'team', 'message')),
  subject_id text not null,
  reason text not null check (char_length(reason) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists cofounder_reports_created_idx on wonderjobs.cofounder_reports (created_at desc);

alter table wonderjobs.cofounder_profiles enable row level security;
alter table wonderjobs.cofounder_teams enable row level security;
alter table wonderjobs.cofounder_team_members enable row level security;
alter table wonderjobs.cofounder_connections enable row level security;
alter table wonderjobs.cofounder_messages enable row level security;
alter table wonderjobs.cofounder_blocks enable row level security;
alter table wonderjobs.cofounder_reports enable row level security;
revoke all on wonderjobs.cofounder_profiles, wonderjobs.cofounder_teams, wonderjobs.cofounder_team_members, wonderjobs.cofounder_connections, wonderjobs.cofounder_messages, wonderjobs.cofounder_blocks, wonderjobs.cofounder_reports from anon, authenticated;
grant all on wonderjobs.cofounder_profiles, wonderjobs.cofounder_teams, wonderjobs.cofounder_team_members, wonderjobs.cofounder_connections, wonderjobs.cofounder_messages, wonderjobs.cofounder_blocks, wonderjobs.cofounder_reports to service_role;
`,
  },
  {
    name: "0041_events.sql",
    sql: `-- WonderWorks Events & Social: events are module-keyed listings (module = 'events'; attrs hold startsAt, capacity, place
-- details) and an RSVP is a module-keyed response (module = 'events') that is going, waitlist, attended, no_show or cancelled.
--   responses.status — adds 'going', 'waitlist', 'attended' and 'no_show' (every existing value stays allowed).
--   responses_once_idx — the Jobs-style "once per listing and email" stays for every module except Talent & Services,
--     Therapists and Events (a person can RSVP again after cancelling); for module = 'events' at most one live RSVP
--     (going or waitlist) per listing and email (responses_events_live_idx).
--   events_rsvp / events_leave / events_set_capacity — the only writers of seats. Each locks the event's listing row
--     (select … for update) before it counts or moves anyone, so two taps, or a cancel racing a new RSVP, are applied one
--     after the other: a seat is never taken twice, capacity is never exceeded, and a waitlisted person is promoted once,
--     oldest first. The server (server/events/seats.ts) calls them after its own tenant, org and capability checks.
-- Read and written only through server/events/*: the organiser's side after the role check (domain/org/permissions.ts::can),
-- filtered by org_id and module; the attendee's by their own tenant (responder_tenant) and module. Additive only. RLS on
-- with no policies, service role only, like every hiring table.
alter table wonderjobs.responses drop constraint if exists responses_status_check;
alter table wonderjobs.responses add constraint responses_status_check check (status in ('applied', 'shortlisted', 'offer', 'accepted', 'closed', 'withdrawn', 'demo_class', 'appointed', 'requested', 'quoted', 'booked', 'done', 'declined', 'cancelled', 'confirmed', 'held', 'going', 'waitlist', 'attended', 'no_show'));
drop index if exists wonderjobs.responses_once_idx;
create unique index if not exists responses_once_idx on wonderjobs.responses (listing_id, email) where module not in ('services', 'therapists', 'events');
create unique index if not exists responses_events_live_idx on wonderjobs.responses (listing_id, email) where module = 'events' and status in ('going', 'waitlist');
create index if not exists responses_events_seats_idx on wonderjobs.responses (listing_id, status, created_at) where module = 'events';

-- Moves waitlisted people into free seats, oldest first. Called only with the listing row already locked.
create or replace function wonderjobs.events_promote(p_listing text, p_at timestamptz)
returns text[] language plpgsql as $$
declare
  cap int;
  taken int;
  got text[] := '{}';
  next_id text;
begin
  select nullif(attrs->>'capacity', '')::int into cap from wonderjobs.listings where id = p_listing and module = 'events';
  if cap is null then
    -- No limit: nobody should be waiting.
    cap := 2147483647;
  end if;
  select count(*) into taken from wonderjobs.responses where listing_id = p_listing and module = 'events' and status = 'going';
  while taken < cap loop
    select id into next_id from wonderjobs.responses
      where listing_id = p_listing and module = 'events' and status = 'waitlist'
      order by created_at, id limit 1;
    exit when next_id is null;
    update wonderjobs.responses set status = 'going', updated_at = p_at where id = next_id and status = 'waitlist';
    got := got || next_id;
    taken := taken + 1;
  end loop;
  return got;
end $$;

-- One RSVP: a seat while there is one, else the waitlist. A second tap by the same person returns the first.
create or replace function wonderjobs.events_rsvp(p_id text, p_listing text, p_tenant text, p_email text, p_name text, p_allow_waitlist boolean, p_at timestamptz)
returns table (out_response_id text, out_status text, out_repeated boolean) language plpgsql as $$
declare
  l wonderjobs.listings%rowtype;
  existing wonderjobs.responses%rowtype;
  cap int;
  taken int;
  st text;
begin
  select * into l from wonderjobs.listings where id = p_listing and module = 'events' and status = 'open' for update;
  if not found then raise exception 'events:not_open'; end if;
  if nullif(l.attrs->>'startsAt', '')::timestamptz <= p_at then raise exception 'events:started'; end if;
  select * into existing from wonderjobs.responses where listing_id = p_listing and module = 'events' and email = p_email and status in ('going', 'waitlist');
  if found then
    return query select existing.id, existing.status, true;
    return;
  end if;
  cap := nullif(l.attrs->>'capacity', '')::int;
  select count(*) into taken from wonderjobs.responses where listing_id = p_listing and module = 'events' and status = 'going';
  st := case when cap is null or taken < cap then 'going' else 'waitlist' end;
  -- The person agreed (events.promote) to take a seat automatically from a waitlist, or they are not put on one.
  if st = 'waitlist' and not p_allow_waitlist then raise exception 'events:full'; end if;
  insert into wonderjobs.responses (id, module, listing_id, org_id, responder_tenant, email, name, status, profile, cover_note, consent_at, created_at, updated_at, deal)
    values (p_id, 'events', p_listing, l.org_id, p_tenant, p_email, p_name, st, '{}'::jsonb, '', p_at, clock_timestamp(), p_at, '{}'::jsonb);
  return query select p_id, st, false;
end $$;

-- Gives a seat or a waitlist place back (the attendee cancels, or the organiser marks a no-show) and promotes from the
-- waitlist. p_to is 'cancelled' or 'no_show' or 'attended'; the caller checked who may do it and passes the matching
-- tenant (the attendee's own) or org (the organiser's), never both empty.
create or replace function wonderjobs.events_leave(p_response text, p_tenant text, p_org text, p_to text, p_at timestamptz)
returns table (out_status text, out_promoted text[]) language plpgsql as $$
declare
  listing text;
  r wonderjobs.responses%rowtype;
  got text[] := '{}';
begin
  if p_tenant is null and p_org is null then raise exception 'events:scope'; end if;
  if p_to not in ('cancelled', 'no_show', 'attended') then raise exception 'events:bad_status'; end if;
  select listing_id into listing from wonderjobs.responses
    where id = p_response and module = 'events' and (p_tenant is null or responder_tenant = p_tenant) and (p_org is null or org_id = p_org);
  if listing is null then raise exception 'events:not_found'; end if;
  perform 1 from wonderjobs.listings where id = listing for update;
  select * into r from wonderjobs.responses where id = p_response and module = 'events';
  if r.status in ('cancelled', 'no_show', 'attended') then
    -- Already left: a retry changes nothing and promotes no one.
    return query select r.status, got;
    return;
  end if;
  if p_to = 'cancelled' and r.status not in ('going', 'waitlist') then raise exception 'events:not_live'; end if;
  if p_to in ('no_show', 'attended') and r.status <> 'going' then raise exception 'events:not_going'; end if;
  update wonderjobs.responses set status = p_to, updated_at = p_at where id = p_response;
  if r.status = 'going' and p_to in ('cancelled', 'no_show') then got := wonderjobs.events_promote(listing, p_at); end if;
  return query select p_to, got;
end $$;

-- The organiser changes the capacity (null = no limit); raising it promotes the waitlist. Lowering it never removes anyone.
create or replace function wonderjobs.events_set_capacity(p_listing text, p_org text, p_capacity int, p_at timestamptz)
returns text[] language plpgsql as $$
declare
  found_id text;
begin
  select id into found_id from wonderjobs.listings where id = p_listing and org_id = p_org and module = 'events' for update;
  if found_id is null then raise exception 'events:not_found'; end if;
  update wonderjobs.listings
    set attrs = case when p_capacity is null then attrs - 'capacity' else jsonb_set(attrs, '{capacity}', to_jsonb(p_capacity)) end, updated_at = p_at
    where id = p_listing;
  return wonderjobs.events_promote(p_listing, p_at);
end $$;

revoke all on function wonderjobs.events_promote(text, timestamptz) from public, anon, authenticated;
revoke all on function wonderjobs.events_rsvp(text, text, text, text, text, boolean, timestamptz) from public, anon, authenticated;
revoke all on function wonderjobs.events_leave(text, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function wonderjobs.events_set_capacity(text, text, int, timestamptz) from public, anon, authenticated;
grant execute on function wonderjobs.events_promote(text, timestamptz) to service_role;
grant execute on function wonderjobs.events_rsvp(text, text, text, text, text, boolean, timestamptz) to service_role;
grant execute on function wonderjobs.events_leave(text, text, text, text, timestamptz) to service_role;
grant execute on function wonderjobs.events_set_capacity(text, text, int, timestamptz) to service_role;
`,
  },
  {
    name: "0042_marketplace.sql",
    sql: `-- WonderWorks Buy, Sell & Rent (module = 'marketplace'): an individual seller's listings, photos, conversations, offers and deals,
-- and the module-keyed safety tables (blocks and reports) any module can use.
--   marketplace_listings — one per item. attrs holds category, price (whole rupees), negotiable, condition and the photo ids,
--     validated by modules/marketplace/domain.ts::cleanListing. A seller is a person (seller_tenant), not a workspace. Open
--     listings are the one cross-tenant read; a listing reported by 3 different people is hidden (state 'hidden').
--   marketplace_photos — listing photos, encrypted per listing like résumé files, metadata stripped on upload, read only
--     through the listing's own route.
--   marketplace_threads — one conversation per listing and buyer, carrying its offers and the deal's marks. Moved only by
--     server/marketplace/threads.ts after its own tenant and capability checks, with an updated_at compare-and-set.
--   marketplace_messages — the thread's messages (no contact details; they travel through Share contact).
--   module_blocks / module_reports — a person blocks another person, or reports a listing, conversation or message, in a module.
--     One report per reporter and subject, so a count of reports is a count of different people.
-- Every read filters by the caller's tenant (seller_tenant / buyer_tenant). Additive only. RLS on with no policies, service role only.
create table if not exists wonderjobs.marketplace_listings (
  id text primary key,
  seller_tenant text not null,
  seller_name text not null default '',
  seller_verified boolean not null default false,
  title text not null check (char_length(title) <= 160),
  description text not null,
  area text not null default '',
  attrs jsonb not null default '{}'::jsonb,
  state text not null default 'draft' check (state in ('draft', 'open', 'sold', 'hidden', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists marketplace_listings_state_idx on wonderjobs.marketplace_listings (state, updated_at desc);
create index if not exists marketplace_listings_seller_idx on wonderjobs.marketplace_listings (seller_tenant, updated_at desc);

create table if not exists wonderjobs.marketplace_photos (
  id text primary key,
  listing_id text not null references wonderjobs.marketplace_listings(id) on delete cascade,
  seller_tenant text not null,
  position int not null default 0,
  mime text not null,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists marketplace_photos_listing_idx on wonderjobs.marketplace_photos (listing_id, position);

create table if not exists wonderjobs.marketplace_threads (
  id text primary key,
  listing_id text not null references wonderjobs.marketplace_listings(id) on delete cascade,
  buyer_tenant text not null,
  seller_tenant text not null,
  buyer_name text not null default '',
  status text not null default 'messaged' check (status in ('messaged', 'offer', 'visit', 'done', 'declined', 'closed')),
  offers jsonb not null default '[]'::jsonb,
  done_marks jsonb not null default '[]'::jsonb,
  shared jsonb not null default '[]'::jsonb,
  end_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists marketplace_threads_live_idx on wonderjobs.marketplace_threads (listing_id, buyer_tenant) where status in ('messaged', 'offer', 'visit');
create index if not exists marketplace_threads_buyer_idx on wonderjobs.marketplace_threads (buyer_tenant, updated_at desc);
create index if not exists marketplace_threads_seller_idx on wonderjobs.marketplace_threads (seller_tenant, updated_at desc);

create table if not exists wonderjobs.marketplace_messages (
  id text primary key,
  thread_id text not null references wonderjobs.marketplace_threads(id) on delete cascade,
  sender_tenant text not null,
  body text not null check (char_length(body) <= 1000),
  risky boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists marketplace_messages_thread_idx on wonderjobs.marketplace_messages (thread_id, created_at);
create index if not exists marketplace_messages_sender_idx on wonderjobs.marketplace_messages (sender_tenant, created_at desc);

create table if not exists wonderjobs.module_blocks (
  module text not null,
  blocker_tenant text not null,
  blocked_tenant text not null,
  created_at timestamptz not null default now(),
  primary key (module, blocker_tenant, blocked_tenant)
);
create index if not exists module_blocks_blocked_idx on wonderjobs.module_blocks (module, blocked_tenant);

create table if not exists wonderjobs.module_reports (
  id text primary key,
  module text not null,
  reporter_tenant text not null,
  subject_kind text not null check (subject_kind in ('listing', 'thread', 'message', 'person')),
  subject_id text not null,
  subject_tenant text,
  reason text not null check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  unique (module, reporter_tenant, subject_kind, subject_id)
);
create index if not exists module_reports_subject_idx on wonderjobs.module_reports (module, subject_kind, subject_id);
create index if not exists module_reports_created_idx on wonderjobs.module_reports (created_at desc);

alter table wonderjobs.marketplace_listings enable row level security;
alter table wonderjobs.marketplace_photos enable row level security;
alter table wonderjobs.marketplace_threads enable row level security;
alter table wonderjobs.marketplace_messages enable row level security;
alter table wonderjobs.module_blocks enable row level security;
alter table wonderjobs.module_reports enable row level security;
revoke all on wonderjobs.marketplace_listings, wonderjobs.marketplace_photos, wonderjobs.marketplace_threads, wonderjobs.marketplace_messages, wonderjobs.module_blocks, wonderjobs.module_reports from anon, authenticated;
grant all on wonderjobs.marketplace_listings, wonderjobs.marketplace_photos, wonderjobs.marketplace_threads, wonderjobs.marketplace_messages, wonderjobs.module_blocks, wonderjobs.module_reports to service_role;
`,
  },
  {
    name: "0043_event_covers.sql",
    sql: `-- WonderWorks Events & Social: one cover photo per event.
--   event_covers — the event's cover (listing_id is the key, so an event has at most one). The bytes are cleaned by
--     server/modules/photo.ts (type read from the file, metadata stripped), then encrypted per event like résumé files.
--     The listing's attrs hold only a version number (attrs.cover, the time it was set), so a search reads no image data.
-- Read and written only through server/events/covers.ts: the organiser's side after the role check (domain/org/permissions.ts::can),
-- filtered by org_id and module; a read by anyone signed in only while the event is open (or by its workspace's members, or by
-- someone holding an RSVP to it). RLS on with no policies, service role only, like every hiring table. Additive only.
create table if not exists wonderjobs.event_covers (
  listing_id text primary key references wonderjobs.listings(id) on delete cascade,
  org_id text not null references wonderjobs.hiring_orgs(id) on delete cascade,
  mime text not null,
  ciphertext text not null,
  updated_at timestamptz not null default now()
);
create index if not exists event_covers_org_idx on wonderjobs.event_covers (org_id);

alter table wonderjobs.event_covers enable row level security;
revoke all on wonderjobs.event_covers from anon, authenticated;
grant all on wonderjobs.event_covers to service_role;
`,
  },
  {
    name: "0044_gateway_state.sql",
    sql: `-- WorksLake External Data Gateway, hosted in the app (owner, 2026-10-31).
--   gateway_state — the gateway's state as three small documents, each its own row so a search never rewrites the big one:
--     'main'     sources, consumers, API keys (hashes only, never a key), audit trail
--     'listings' what the collector found (written only by a collection run)
--     'usage'    per-key request counts (written lazily, trimmed to 93 days)
--   version is compared on every write (a write that lost a race is retried), so two requests never overwrite each other.
-- Read and written only through server/gateway/store.ts, which runs inside the gateway's own admin/consumer checks; nothing
-- here is a candidate's data and no row is tenant-scoped. RLS on with no policies, service role only. Additive only.
create table if not exists wonderjobs.gateway_state (
  id text primary key,
  version bigint not null default 1,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);

alter table wonderjobs.gateway_state enable row level security;
revoke all on wonderjobs.gateway_state from anon, authenticated;
grant all on wonderjobs.gateway_state to service_role;
`,
  },
  {
    name: "0045_gateway_listings.sql",
    sql: `-- WorksLake gateway listings, one row per listing (the single 'listings' document in gateway_state outgrew one write).
--   doc          the listing as the gateway serves it (title, organisation, place, description, link, dates, attributes)
--   search_text  lower-case title + organisation + description, for the word filter
--   sort_at      the source's posting date, else when it was seen: newest first
-- Read and written only through server/gateway/store.ts, inside the gateway's own admin/consumer checks. No candidate's
-- data and nothing tenant-scoped: these are public listings from sources with documented reuse rights. RLS on with no
-- policies, service role only. Additive only.
create table if not exists wonderjobs.gateway_listings (
  id text primary key,
  source_id text not null,
  module text not null,
  location text not null default '',
  search_text text not null default '',
  sort_at timestamptz not null,
  observed_at timestamptz not null,
  expires_at timestamptz not null,
  doc jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists gateway_listings_module_sort_idx on wonderjobs.gateway_listings (module, sort_at desc, id);
create index if not exists gateway_listings_source_idx on wonderjobs.gateway_listings (source_id, observed_at);
create index if not exists gateway_listings_expires_idx on wonderjobs.gateway_listings (expires_at);

alter table wonderjobs.gateway_listings enable row level security;
revoke all on wonderjobs.gateway_listings from anon, authenticated;
grant all on wonderjobs.gateway_listings to service_role;
`,
  },
  {
    name: "0046_company_bans.sql",
    sql: `-- Company bans (owner, 2026-11-01: "give option to ban companies"). A platform admin can ban a company in WorksLake's
-- company directory; its listings are then left out of every module's search results. Platform-wide data, no tenant:
--   banned_at  when it was banned (null: not banned)
--   ban_reason the admin's reason, shown in the directory
--   banned_by  the admin who banned it (also in the audit log)
-- Additive only; the partial index keeps the "banned" list and search's check cheap.
alter table wonderjobs.jobslake_companies add column if not exists banned_at timestamptz;
alter table wonderjobs.jobslake_companies add column if not exists ban_reason text;
alter table wonderjobs.jobslake_companies add column if not exists banned_by text;
create index if not exists jobslake_companies_banned_idx on wonderjobs.jobslake_companies (banned_at) where banned_at is not null;
`,
  },
  {
    name: "0047_db_usage.sql",
    sql: `-- Database usage for the admin's storage safeguards (owner, 2026-11-01: "build the safeguards ... give the safeguards
-- parameter adjustment fine tune option in admin"). Read-only: the database's size and its largest tables, so the
-- admin can see how close the plan's limit is. Callable only by the service role (the admin route checks the admin).
create or replace function wonderjobs.db_usage()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog
as $$
  select jsonb_build_object(
    'db_bytes', pg_database_size(current_database()),
    'tables', coalesce((
      select jsonb_agg(t order by (t->>'bytes')::bigint desc)
      from (
        select jsonb_build_object('name', c.relname, 'rows', greatest(c.reltuples, 0)::bigint, 'bytes', pg_total_relation_size(c.oid)) as t
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'wonderjobs' and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc
        limit 12
      ) s
    ), '[]'::jsonb)
  );
$$;
revoke all on function wonderjobs.db_usage() from public, anon, authenticated;
grant execute on function wonderjobs.db_usage() to service_role;
`,
  },
  {
    name: "0048_db_health.sql",
    sql: `-- Database health for the admin's Databases page (owner, 2026-11-01: "a dedicated section/page to view the db usage and
-- performance for application database and data database"). Read-only: connections, the longest running query, the
-- cache hit rate, commits/rollbacks/deadlocks, when the server started, and the slowest statements. Callable only by
-- the service role (the admin route checks the admin).
create or replace function wonderjobs.db_health()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $fn$
declare
  slow jsonb := '[]'::jsonb;
begin
  -- The slowest statements by mean time, when pg_stat_statements is installed (Supabase installs it in "extensions").
  begin
    execute $q$
      select coalesce(jsonb_agg(s), '[]'::jsonb) from (
        select left(regexp_replace(query, '\\s+', ' ', 'g'), 160) as query, calls, round(mean_exec_time::numeric, 1) as mean_ms, round(total_exec_time::numeric) as total_ms
        from extensions.pg_stat_statements
        where dbid = (select oid from pg_database where datname = current_database()) and calls > 5
        order by mean_exec_time desc limit 5
      ) s $q$ into slow;
  exception when others then slow := '[]'::jsonb;
  end;
  return jsonb_build_object(
    'connections', (select jsonb_build_object(
      'active', count(*) filter (where state = 'active'),
      'idle', count(*) filter (where state like 'idle%'),
      'total', count(*),
      'max', current_setting('max_connections')::int)
      from pg_stat_activity where datname = current_database()),
    'longest_query_sec', coalesce((select round(extract(epoch from max(now() - query_start)))::int from pg_stat_activity
      where datname = current_database() and state = 'active' and pid <> pg_backend_pid()), 0),
    'cache_hit_pct', (select round(100.0 * blks_hit / nullif(blks_hit + blks_read, 0), 1) from pg_stat_database where datname = current_database()),
    'commits', (select xact_commit from pg_stat_database where datname = current_database()),
    'rollbacks', (select xact_rollback from pg_stat_database where datname = current_database()),
    'deadlocks', (select deadlocks from pg_stat_database where datname = current_database()),
    'stats_since', (select stats_reset from pg_stat_database where datname = current_database()),
    'started_at', pg_postmaster_start_time(),
    'slow_queries', slow
  );
end;
$fn$;
revoke all on function wonderjobs.db_health() from public, anon, authenticated;
grant execute on function wonderjobs.db_health() to service_role;
`,
  },
  {
    name: "0049_cofounders_shareable.sql",
    sql: `-- WonderWorks Co-founders: an owner decides whether others may share their profile or team outside WonderWorks
-- (owner, 2026-11-03: "Let others share my profile", off by default).
--   cofounder_profiles.shareable, cofounder_teams.shareable — false unless the owner turns it on. When false, Share on
--     that profile or team sends only a generic Co-founders on WonderWorks message with no profile content. It is set only
--     by the owner (server/cofounders/profiles.ts and teams.ts, after the tenant and founder checks); another person's
--     Share reads it and never changes it. Every existing row stays false.
-- Additive only, no new filter or order, so no new index.
alter table wonderjobs.cofounder_profiles add column if not exists shareable boolean not null default false;
alter table wonderjobs.cofounder_teams add column if not exists shareable boolean not null default false;
`,
  },
  {
    name: "0050_talent_photo_resume.sql",
    sql: `-- Hiring talent: a job seeker open to recruiters may also show their photo and share one résumé file (owner,
-- 2026-11-20: "add photo of the user, link to full profile along with link of resume"). Both off unless they turn
-- them on, on You → Recruiters.
--   talent_profiles.show_photo — false unless the seeker turns it on; recruiters then read wj.avatar through
--     server/hiring.ts::talentPhoto (talent.search permission, profile still open).
--   talent_profiles.resume_file_id — null unless the seeker picks one of their own résumé files (checked against
--     their own files on save); read through server/hiring.ts::talentResume under the same checks.
-- Additive only, no new filter or order, so no new index.
alter table wonderjobs.talent_profiles add column if not exists show_photo boolean not null default false;
alter table wonderjobs.talent_profiles add column if not exists resume_file_id text;
`,
  },
  {
    name: "0051_network.sql",
    sql: `-- WonderWorks Network (owner, 2026-11-20: LinkedIn-style networking between members, in every module's tabs).
-- A third cross-tenant read, by design and opt-in: a member's network profile exists only while they are on the network,
-- and each part of it is shown to Everyone on the network, to Connections, or to nobody (tiers), as the member chose.
-- All access goes through server/network/*.ts, which checks the viewer is on the network, the tiers, blocks and the
-- connection; every query names the tenant, pair or connection it is scoped to. RLS is on with no policies (service role).
--   network_profiles     — one per member on the network (tenant_id), found by public_id; never holds email or phone.
--   network_connections  — one row per pair (pair_key, unique): pending → connected, or ignored / withdrawn / removed.
--   network_messages     — between two connected members, by connection.
--   network_updates      — things a member did and chose to share with their connections (a new role, a status, a shared listing).
create table if not exists wonderjobs.network_profiles (
  tenant_id text primary key,
  public_id text not null unique,
  name text not null default '',
  headline text not null default '',
  location text not null default '',
  about text not null default '',
  skills text[] not null default '{}',
  experience jsonb not null default '[]'::jsonb,
  education jsonb not null default '[]'::jsonb,
  tiers jsonb not null default '{}'::jsonb,
  find_by text not null default 'everyone',
  requests_from text not null default 'everyone',
  statuses text[] not null default '{}',
  share_updates boolean not null default true,
  has_photo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists network_profiles_updated_idx on wonderjobs.network_profiles (updated_at desc);

create table if not exists wonderjobs.network_connections (
  id text primary key,
  pair_key text not null unique,
  requester text not null,
  recipient text not null,
  status text not null default 'pending',
  how text not null default '',
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists network_connections_requester_idx on wonderjobs.network_connections (requester, status, updated_at desc);
create index if not exists network_connections_recipient_idx on wonderjobs.network_connections (recipient, status, updated_at desc);

create table if not exists wonderjobs.network_messages (
  id text primary key,
  connection_id text not null,
  sender_tenant text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists network_messages_connection_idx on wonderjobs.network_messages (connection_id, created_at);

create table if not exists wonderjobs.network_updates (
  id text primary key,
  tenant_id text not null,
  kind text not null,
  module text not null default '',
  text text not null default '',
  href text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists network_updates_tenant_idx on wonderjobs.network_updates (tenant_id, created_at desc);

alter table wonderjobs.network_profiles enable row level security;
alter table wonderjobs.network_connections enable row level security;
alter table wonderjobs.network_messages enable row level security;
alter table wonderjobs.network_updates enable row level security;
revoke all on wonderjobs.network_profiles, wonderjobs.network_connections, wonderjobs.network_messages, wonderjobs.network_updates from anon, authenticated;
grant all on wonderjobs.network_profiles, wonderjobs.network_connections, wonderjobs.network_messages, wonderjobs.network_updates to service_role;
`,
  },
  {
    name: "0052_network_feed.sql",
    sql: `-- WonderWorks Network feed (owner, 2026-11-21): posts a member addressed to everyone on the network are read by kind,
-- newest first (server/network/social.ts::feedFor). No new column: a post is a network_updates row whose kind is
-- 'post' (the author's connections) or 'post:everyone'. Additive: one index for that read.
create index if not exists network_updates_kind_idx on wonderjobs.network_updates (kind, created_at desc);
`,
  },
  {
    name: "0053_network_post_about.sql",
    sql: `-- WonderWorks Network posts from any module (owner, 2026-11-21: "creating post should be possible from various modules"):
-- a post may carry the listing the member was looking at. Its public page goes in the existing href; this adds its
-- title, so the feed can show what the post is about. Additive, empty by default; no new filter or order, so no index.
alter table wonderjobs.network_updates add column if not exists about text;
`,
  },
  {
    name: "0054_hiring_workspace_survives_creator.sql",
    sql: `-- Hiring workspaces outlive the account that created them (owner, 2026-11-21: deleting an account does not delete a
-- hiring workspace the person owns). hiring_orgs.created_by referenced tenants with "on delete cascade", so deleting the
-- creator's account deleted the workspace with its jobs, applications and conversations. Now the column may be empty and
-- a deleted creator only empties it; server/hiringAccount.ts hands the workspace to its next owner first.
alter table wonderjobs.hiring_orgs alter column created_by drop not null;
do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    join pg_attribute att on att.attrelid = rel.oid and att.attnum = any (con.conkey)
    where nsp.nspname = 'wonderjobs' and rel.relname = 'hiring_orgs' and con.contype = 'f' and att.attname = 'created_by'
  loop
    execute format('alter table wonderjobs.hiring_orgs drop constraint %I', c);
  end loop;
end $$;
alter table wonderjobs.hiring_orgs add constraint hiring_orgs_created_by_fkey foreign key (created_by) references wonderjobs.tenants(id) on delete set null;
`,
  },
  {
    name: "0055_network_reactions_comments.sql",
    sql: `-- WonderWorks Network (owner, 2026-11-21: "give option to react, comment and reshare"):
--   network_reactions — one reaction per member per post or update (like, celebrate, support, insightful).
--   network_comments  — a member's comment on a post or update they can see.
--   network_updates.reshare_of — a reshare is a post that quotes another post addressed to everyone.
-- Neither table has a foreign key to tenants: account erasure removes them (server/network/account.ts).
create table if not exists wonderjobs.network_reactions (
  update_id text not null,
  tenant_id text not null,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (update_id, tenant_id)
);
create index if not exists network_reactions_tenant_idx on wonderjobs.network_reactions (tenant_id);

create table if not exists wonderjobs.network_comments (
  id text primary key,
  update_id text not null,
  tenant_id text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists network_comments_update_idx on wonderjobs.network_comments (update_id, created_at);
create index if not exists network_comments_tenant_idx on wonderjobs.network_comments (tenant_id, created_at desc);

alter table wonderjobs.network_updates add column if not exists reshare_of text;
create index if not exists network_updates_reshare_idx on wonderjobs.network_updates (reshare_of) where reshare_of is not null;

alter table wonderjobs.network_reactions enable row level security;
alter table wonderjobs.network_comments enable row level security;
revoke all on wonderjobs.network_reactions, wonderjobs.network_comments from anon, authenticated;
grant all on wonderjobs.network_reactions, wonderjobs.network_comments to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0056_network_media.sql",
    sql: `-- WonderWorks Network (owner, 2026-11-21: "add option to add images and video here"): photos on posts, up to four.
--   network_media — one photo, encrypted like listing photos (server/network/media.ts), metadata stripped. A photo is
--                   uploaded before its post and attached when the member presses Post; one never attached goes after a day.
--   network_updates.media — the attached photos' ids in order, so the feed never reads the photos themselves.
-- No foreign key to tenants: account erasure removes the photos (server/network/account.ts).
create table if not exists wonderjobs.network_media (
  id text primary key,
  tenant_id text not null,
  update_id text,
  position integer not null default 0,
  mime text not null,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists network_media_update_idx on wonderjobs.network_media (update_id);
create index if not exists network_media_tenant_idx on wonderjobs.network_media (tenant_id, created_at desc);
alter table wonderjobs.network_updates add column if not exists media jsonb;
alter table wonderjobs.network_media enable row level security;
revoke all on wonderjobs.network_media from anon, authenticated;
grant all on wonderjobs.network_media to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0057_contact_exchanges.sql",
    sql: `-- Sharing phone and email safely (owner, 2026-11-21: "masking option on by default and share only on mutual consent"):
-- one row per person per conversation, holding what they offered, encrypted by the app (server/contact/exchange.ts).
-- The other person sees it masked until they offer theirs back. Every module uses it (module + subject_id name the
-- conversation). No foreign key to tenants: account erasure removes a person's offers and the offers made to them.
create table if not exists wonderjobs.contact_exchanges (
  module text not null,
  subject_id text not null,
  tenant_id text not null,
  other_tenant text not null,
  phone text,
  email text,
  created_at timestamptz not null default now(),
  primary key (module, subject_id, tenant_id)
);
create index if not exists contact_exchanges_tenant_idx on wonderjobs.contact_exchanges (tenant_id);
create index if not exists contact_exchanges_other_idx on wonderjobs.contact_exchanges (other_tenant);
alter table wonderjobs.contact_exchanges enable row level security;
revoke all on wonderjobs.contact_exchanges from anon, authenticated;
grant all on wonderjobs.contact_exchanges to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0058_network_communities.sql",
    sql: `-- WonderWorks Network communities and discussions (owner, 2026-11-22: "allow creation of communities and creation of
-- discussion threads ... easy to follow even when the discussions are long and complicated"):
--   network_communities        — a community: name, about, rules, public or private, open or approval to join.
--   network_community_members  — who is in it and as what (owner, moderator, member), or pending / banned.
--   network_threads            — a discussion in a community: title, text, pinned, locked, reply count, last activity.
--   network_replies            — a reply to the discussion or to another reply (parent_id), kept as a tree.
--   network_votes              — one like per member per discussion or reply.
--   network_thread_marks       — when a member last read a discussion, and whether they follow it.
-- No foreign key to tenants: account erasure removes or hands on a person's rows (server/network/account.ts).
create table if not exists wonderjobs.network_communities (
  id text primary key,
  name text not null,
  about text not null default '',
  rules text not null default '',
  visibility text not null default 'public',
  join_policy text not null default 'open',
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists network_communities_visibility_idx on wonderjobs.network_communities (visibility, updated_at desc);

create table if not exists wonderjobs.network_community_members (
  community_id text not null,
  tenant_id text not null,
  role text not null default 'member',
  status text not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (community_id, tenant_id)
);
create index if not exists network_community_members_tenant_idx on wonderjobs.network_community_members (tenant_id);

create table if not exists wonderjobs.network_threads (
  id text primary key,
  community_id text not null,
  tenant_id text not null,
  title text not null,
  body text not null default '',
  pinned boolean not null default false,
  locked boolean not null default false,
  reply_count integer not null default 0,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists network_threads_community_idx on wonderjobs.network_threads (community_id, last_activity_at desc);
create index if not exists network_threads_tenant_idx on wonderjobs.network_threads (tenant_id);

create table if not exists wonderjobs.network_replies (
  id text primary key,
  thread_id text not null,
  parent_id text,
  tenant_id text not null,
  body text not null,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index if not exists network_replies_thread_idx on wonderjobs.network_replies (thread_id, created_at);
create index if not exists network_replies_tenant_idx on wonderjobs.network_replies (tenant_id);

create table if not exists wonderjobs.network_votes (
  subject_id text not null,
  tenant_id text not null,
  created_at timestamptz not null default now(),
  primary key (subject_id, tenant_id)
);
create index if not exists network_votes_tenant_idx on wonderjobs.network_votes (tenant_id);

create table if not exists wonderjobs.network_thread_marks (
  thread_id text not null,
  tenant_id text not null,
  read_at timestamptz,
  following boolean not null default false,
  primary key (thread_id, tenant_id)
);
create index if not exists network_thread_marks_tenant_idx on wonderjobs.network_thread_marks (tenant_id);

alter table wonderjobs.network_communities enable row level security;
alter table wonderjobs.network_community_members enable row level security;
alter table wonderjobs.network_threads enable row level security;
alter table wonderjobs.network_replies enable row level security;
alter table wonderjobs.network_votes enable row level security;
alter table wonderjobs.network_thread_marks enable row level security;
revoke all on wonderjobs.network_communities, wonderjobs.network_community_members, wonderjobs.network_threads, wonderjobs.network_replies, wonderjobs.network_votes, wonderjobs.network_thread_marks from anon, authenticated;
grant all on wonderjobs.network_communities, wonderjobs.network_community_members, wonderjobs.network_threads, wonderjobs.network_replies, wonderjobs.network_votes, wonderjobs.network_thread_marks to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0059_community_modules.sql",
    sql: `-- Modules in communities (owner, 2026-11-22: "integrate modules and it contents on community level ... seamless"):
--   network_communities.module — the module a community is about (jobs, teaching, events …), optional.
--   network_threads.href / about / module — the listing a discussion carries: its public page, its title, its module.
-- Additive and empty by default. Discover orders by module in memory over a capped read, so no new index.
alter table wonderjobs.network_communities add column if not exists module text;
alter table wonderjobs.network_threads add column if not exists href text;
alter table wonderjobs.network_threads add column if not exists about text;
alter table wonderjobs.network_threads add column if not exists module text;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0060_network_vote_value.sql",
    sql: `-- Upvote and downvote on community discussions and replies (owner, 2026-11-22: "instead of like, give upvote, downvote
-- feature here"): each member's vote is +1 or -1; a discussion's or reply's score is their sum. Existing rows were likes,
-- so they count as +1. No new filter or order (votes are read by subject_id, already the primary key's first column).
alter table wonderjobs.network_votes add column if not exists value smallint not null default 1;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0061_community_moderation.sql",
    sql: `-- Community moderation, as on Reddit (owner, 2026-11-23: "add option to add moderators in the community, moderators will
-- have multiple functions ... also have some automatic mods in each community", and "give option to owner and mod to add
-- members"):
--   network_community_members.perms / mod_invite — a moderator's permissions; an open invitation to moderate.
--   network_community_members.invited_by         — who invited a member who hasn't answered yet (status 'invited').
--   network_community_members.banned_until       — when a ban ends (empty: permanent).
--   network_communities.automod                  — the community's AutoMod rules (empty: the defaults, on).
--   network_threads / network_replies .state     — live, held for review, or removed by the moderators; mod_note says why.
--   network_community_reports                    — one report per member per discussion or reply, for the mod queue.
--   network_mod_log                              — what each moderator, and AutoMod, did.
-- No foreign key to tenants: account erasure removes or hands on a person's rows (server/network/communities.ts).
alter table wonderjobs.network_community_members add column if not exists perms text[];
alter table wonderjobs.network_community_members add column if not exists mod_invite text[];
alter table wonderjobs.network_community_members add column if not exists invited_by text;
alter table wonderjobs.network_community_members add column if not exists banned_until timestamptz;
alter table wonderjobs.network_communities add column if not exists automod jsonb;
alter table wonderjobs.network_threads add column if not exists state text not null default 'live';
alter table wonderjobs.network_threads add column if not exists mod_note text;
alter table wonderjobs.network_replies add column if not exists state text not null default 'live';
alter table wonderjobs.network_replies add column if not exists mod_note text;
create index if not exists network_community_members_community_idx on wonderjobs.network_community_members (community_id, status);

create table if not exists wonderjobs.network_community_reports (
  subject_id text not null,
  community_id text not null,
  tenant_id text not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  primary key (subject_id, tenant_id)
);
create index if not exists network_community_reports_community_idx on wonderjobs.network_community_reports (community_id, created_at desc);
create index if not exists network_community_reports_tenant_idx on wonderjobs.network_community_reports (tenant_id);

create table if not exists wonderjobs.network_mod_log (
  id text primary key,
  community_id text not null,
  actor_tenant text not null,
  action text not null,
  subject_id text,
  target_tenant text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists network_mod_log_community_idx on wonderjobs.network_mod_log (community_id, created_at desc);
create index if not exists network_mod_log_actor_idx on wonderjobs.network_mod_log (actor_tenant);
create index if not exists network_mod_log_target_idx on wonderjobs.network_mod_log (target_tenant);

alter table wonderjobs.network_community_reports enable row level security;
alter table wonderjobs.network_mod_log enable row level security;
revoke all on wonderjobs.network_community_reports, wonderjobs.network_mod_log from anon, authenticated;
grant all on wonderjobs.network_community_reports, wonderjobs.network_mod_log to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0062_community_photos.sql",
    sql: `-- A community's own photo (owner, 2026-11-23: "add option to change profile picture of community"):
--   network_communities.photo_at   — when its photo last changed (empty: none, the letter mark shows).
--   network_community_photos       — the photo itself: square, at most 512 px, re-encoded with no metadata, base64.
-- No person column: who changed it goes in the mod log. One row per community, read by its primary key.
alter table wonderjobs.network_communities add column if not exists photo_at timestamptz;
create table if not exists wonderjobs.network_community_photos (
  community_id text primary key,
  mime text not null,
  data text not null,
  created_at timestamptz not null default now()
);
alter table wonderjobs.network_community_photos enable row level security;
revoke all on wonderjobs.network_community_photos from anon, authenticated;
grant all on wonderjobs.network_community_photos to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0063_contact_messages_tenant_idx.sql",
    sql: `-- Send feedback (owner, 2026-12-23) keeps members' feedback in contact_messages and lists each member their own:
-- an index for that read, and for account export and deletion, which filter by the same column.
create index if not exists contact_messages_tenant_idx on wonderjobs.contact_messages (tenant_id, created_at desc);
`,
  },
  {
    name: "0064_network_threads_href_idx.sql",
    sql: `-- Discussions about a course (owner, 2026-12-23: communities linked with Find and courses): the course page reads the
-- discussions that carry it, by \`href\`. Most discussions carry nothing, so the index leaves those out.
create index if not exists network_threads_href_idx on wonderjobs.network_threads (href, last_activity_at desc) where href is not null;
`,
  },
  {
    name: "0065_portfolios.sql",
    sql: `-- Portfolio pages (owner, 2026-12-23: "make this as a shareable portfolio page, showing your resume and achievements").
--   portfolios      — one per member: the draft (their choices) and, once they publish, a copy of exactly what the page
--                     shows. Anything hidden is never in the published copy. \`slug\` is the live address (/p/<slug>).
--   portfolio_media — the pictures a member adds to their work, encrypted, metadata stripped (server/portfolio/).
-- Both go with the tenant row.
create table if not exists wonderjobs.portfolios (
  tenant_id text primary key references wonderjobs.tenants(id) on delete cascade,
  id text not null unique,
  slug text unique,
  draft jsonb not null,
  published jsonb,
  published_hash text,
  open_to text not null default 'public' check (open_to in ('public', 'network', 'connections')),
  indexable boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists wonderjobs.portfolio_media (
  id text primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  mime text not null,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
create index if not exists portfolio_media_tenant_idx on wonderjobs.portfolio_media (tenant_id, created_at desc);
alter table wonderjobs.portfolios enable row level security;
alter table wonderjobs.portfolio_media enable row level security;
revoke all on wonderjobs.portfolios from anon, authenticated;
revoke all on wonderjobs.portfolio_media from anon, authenticated;
grant all on wonderjobs.portfolios to service_role;
grant all on wonderjobs.portfolio_media to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0066_course_purchases.sql",
    sql: `-- Skill Up courses sold one at a time (owner, 2026-12-23: "take cue from Udemy to implement the course charging model").
-- One row per Razorpay order: the course, what was charged, and where it stands. A member owns a course while a row of
-- theirs is paid and not refunded. Server-only like every table: RLS on, nothing granted to anon/authenticated, every
-- member read filtered by tenant in application code. The row goes with the account; the money stays in billing_ledger.
create table if not exists wonderjobs.course_purchases (
  order_id text primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  course text not null,
  -- Paise (the currency's smallest unit): the course's full price, and what this order charges.
  list_amount bigint not null check (list_amount > 0),
  amount bigint not null check (amount > 0),
  currency text not null,
  coupon text,
  -- Made with Razorpay's test keys: no money moved.
  test boolean not null default false,
  status text not null check (status in ('created', 'expired', 'paid', 'refund_requested', 'refund_declined', 'refunding', 'refunded')),
  payment_id text,
  refund_id text,
  refund_reason text,
  -- Lessons opened of the course's lessons when the refund was asked for.
  lessons_opened integer,
  lessons_total integer,
  created_at text not null,
  paid_at text,
  refund_requested_at text,
  refunded_at text
);
create index if not exists course_purchases_tenant_idx on wonderjobs.course_purchases (tenant_id, course);
create index if not exists course_purchases_status_idx on wonderjobs.course_purchases (status, created_at desc);
create index if not exists course_purchases_coupon_idx on wonderjobs.course_purchases (coupon) where coupon is not null;
alter table wonderjobs.course_purchases enable row level security;
revoke all on wonderjobs.course_purchases from anon, authenticated;
grant all on wonderjobs.course_purchases to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0067_application_file_size.sql",
    sql: `-- Résumé files uploaded on careers pages (WORKS-36, 2026-12-24). Anyone can apply there without an account, so what
-- they may store in a day is limited: the check reads the newest files' sizes and times, never the files.
-- Additive: one column (null on files kept before it) and one index.
alter table wonderjobs.job_application_files add column if not exists size_bytes integer;
create index if not exists job_application_files_created_idx on wonderjobs.job_application_files (created_at desc);
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0068_sign_in_emails.sql",
    sql: `-- Sign-in emails (WJ-1370, WJ-1371).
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
`,
  },
  {
    name: "0069_ai_limit_status.sql",
    sql: `-- What the WonderApps dashboard shows about WonderWorks AI's monthly limit (owner, 2026-12-25: "send an alert to admin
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
`,
  },
  {
    name: "0070_portfolio_talk.sql",
    sql: `-- Portfolio pages people can answer (owner, 2026-12-25: "able to share it, should be able to like it, should be able to
-- comment on it"), and a count of how often a member had theirs written today.
--   portfolio_likes    — one per member per page.
--   portfolio_comments — a member's comment, with the name they posted it as.
-- Both go with the page, and with the account of whoever wrote them.
create table if not exists wonderjobs.portfolio_likes (
  portfolio_id text not null references wonderjobs.portfolios(id) on delete cascade,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (portfolio_id, tenant_id)
);
create table if not exists wonderjobs.portfolio_comments (
  id text primary key,
  portfolio_id text not null references wonderjobs.portfolios(id) on delete cascade,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  name text not null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists portfolio_likes_tenant_idx on wonderjobs.portfolio_likes (tenant_id);
create index if not exists portfolio_comments_page_idx on wonderjobs.portfolio_comments (portfolio_id, created_at desc);
create index if not exists portfolio_comments_tenant_idx on wonderjobs.portfolio_comments (tenant_id, created_at desc);
alter table wonderjobs.portfolio_likes enable row level security;
alter table wonderjobs.portfolio_comments enable row level security;
revoke all on wonderjobs.portfolio_likes from anon, authenticated;
revoke all on wonderjobs.portfolio_comments from anon, authenticated;
grant all on wonderjobs.portfolio_likes to service_role;
grant all on wonderjobs.portfolio_comments to service_role;
alter table wonderjobs.portfolios add column if not exists written_on date;
alter table wonderjobs.portfolios add column if not exists written_count integer not null default 0;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0071_course_requests.sql",
    sql: `-- Courses members ask for in Skill Up (owner, 2026-12-26: "give an option for user to request for a content"). One row
-- per request: what they want to learn, and where the team has got with it. Server-only like every table: RLS on,
-- nothing granted to anon/authenticated, every member read filtered by tenant in application code; the whole list is
-- read only behind the platform admin check. The rows go with the account.
create table if not exists wonderjobs.course_requests (
  id uuid primary key,
  tenant_id text not null references wonderjobs.tenants(id) on delete cascade,
  name text not null,
  email text not null,
  topic text not null,
  covers text not null,
  field text,
  level text,
  goal text,
  format text,
  status text not null default 'new' check (status in ('new', 'planned', 'added', 'declined')),
  -- The course that answers it, once added.
  course text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists course_requests_tenant_idx on wonderjobs.course_requests (tenant_id, created_at desc);
create index if not exists course_requests_created_idx on wonderjobs.course_requests (created_at desc);
alter table wonderjobs.course_requests enable row level security;
revoke all on wonderjobs.course_requests from anon, authenticated;
grant all on wonderjobs.course_requests to service_role;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0072_network_by_default.sql",
    sql: `-- Everyone is on the Network by default (owner, 2026-12-26: "The user should be added to the network by default with
-- the basic information you have"). \`auto\` marks a profile WonderWorks made from the member's basics (name, photo,
-- headline, place, skills): it follows their Career Profile until they save it themselves. Profiles members made are
-- not touched. Who left the network is kept in their own \`wj.network\` document, so nobody who left is added again.
alter table wonderjobs.network_profiles add column if not exists auto boolean not null default false;
notify pgrst, 'reload schema';
`,
  },
  {
    name: "0073_member_numbers.sql",
    sql: `-- The order members joined in, for the Founding member badge (the first 100 real members; the rule itself is set in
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
`,
  },
  {
    name: "0074_member_sources.sql",
    sql: `-- Where each new member came from (WORKS-99): the kind of place, the tags on our own link and the first public page.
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
`,
  },
  {
    name: "0075_left_out_accounts.sql",
    sql: `-- Keeps our own and test accounts out of every number on the WonderApps portal (owner, 2026-12-28: "ensure it never
-- includes any data related to test accounts or accounts that i am using for development"). One rule, \`left_out\`, used by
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
`,
  },
  {
    name: "0076_left_out_ids.sql",
    sql: `-- Lets our own server read which accounts are left out of the numbers (the rule in 0075), so Admin → Courses →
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
`,
  },
  {
    name: "0077_users_list.sql",
    sql: `-- One row per member for the WonderApps portal's private Users page (owner, 2026-12-29). The portal reads it live and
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
`,
  },
  {
    name: "0078_visitor_searches.sql",
    sql: `-- Find without an account (owner, 2026-12-29): how often some words were searched on a day, in which module and place.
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
`,
  },
  {
    name: "0079_customer_tickets.sql",
    sql: `-- How far each message from Feedback / complaints got on its way to the WonderApps portal, which makes a customer ticket
-- of it (owner, 2026-12-29; server/feedback/tickets.ts). It holds our id of the message, never its words or whose it is.
-- No foreign key to contact_messages: after an account is deleted the row stays until the portal has dropped the words.
create table if not exists wonderjobs.customer_tickets (
  ref uuid primary key,
  state text not null default 'waiting' check (state in ('waiting','sent','refused','stopped','forget')),
  ticket text check (length(ticket) <= 40),
  try_after timestamptz,
  problem text,
  created_at timestamptz not null default now()
);
-- The hourly run asks only for what is still to do.
create index if not exists customer_tickets_todo_idx on wonderjobs.customer_tickets (state, created_at) where state in ('waiting','forget');
create index if not exists customer_tickets_created_at_idx on wonderjobs.customer_tickets (created_at desc);
alter table wonderjobs.customer_tickets enable row level security;
revoke all on wonderjobs.customer_tickets from public, anon, authenticated;
grant all on wonderjobs.customer_tickets to service_role;
`,
  },
  {
    name: "0080_uncounted_visitor_searches.sql",
    sql: `-- Our own and test searches at /find stay out of the numbers (owner's rule, 2026-12-28; WJ-1772). They are kept as one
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
`,
  },
  {
    name: "0081_skill_up_totals.sql",
    sql: `-- Skill Up's totals for the WonderApps dashboard (owner, 2026-12-29): eight read-only views over one platform document,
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
`,
  },
  {
    name: "0082_skill_up_ask.sql",
    sql: `-- The WonderApps dashboard's Refresh asks WonderWorks to work Skill Up's totals out at that moment (owner,
-- 2026-12-29). This makes the key it asks with, at random and here, so nobody handles it: one platform document
-- the server checks (src/server/skillup/totals.ts), and one view only the portal's role can read. The key allows that
-- count and nothing else. Only adds; run again, it keeps the key. Skipped where the portal's schema and role don't exist.
do $migration$
begin
  if exists (select 1 from pg_namespace where nspname = 'wonderapps_dashboard') and exists (select 1 from pg_roles where rolname = 'wonderapps_dashboard') then
    insert into wonderjobs.tenants (id) values ('__platform__') on conflict do nothing;
    insert into wonderjobs.app_state (tenant_id, store, state)
      values ('__platform__', 'wj.skillupask', jsonb_build_object('key', encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex')))
      on conflict do nothing;
    execute $view$ create or replace view wonderapps_dashboard.skill_up_ask as
      select s.state ->> 'key' as key from wonderjobs.app_state s where s.tenant_id = '__platform__' and s.store = 'wj.skillupask' $view$;
    execute 'revoke all on wonderapps_dashboard.skill_up_ask from public, anon, authenticated';
    execute 'grant select on wonderapps_dashboard.skill_up_ask to wonderapps_dashboard';
  end if;
end
$migration$;
`,
  },
];
