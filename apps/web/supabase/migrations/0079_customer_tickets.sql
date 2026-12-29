-- How far each message from Feedback / complaints got on its way to the WonderApps portal, which makes a customer ticket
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
