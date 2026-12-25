-- Courses members ask for in Skill Up (owner, 2026-12-26: "give an option for user to request for a content"). One row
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
