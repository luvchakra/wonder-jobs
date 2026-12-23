-- Portfolio pages (owner, 2026-12-23: "make this as a shareable portfolio page, showing your resume and achievements").
--   portfolios      — one per member: the draft (their choices) and, once they publish, a copy of exactly what the page
--                     shows. Anything hidden is never in the published copy. `slug` is the live address (/p/<slug>).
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
