-- Portfolio pages people can answer (owner, 2026-12-25: "able to share it, should be able to like it, should be able to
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
