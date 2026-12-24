-- Notification emails sent each day (WJ-1380), counted so they stay inside the mailbox's daily allowance and always leave
-- room for sign-in emails, which go from the same mailbox. A count per day only: no person, address or message.
create table if not exists wonderjobs.notice_emails (
  day date primary key,
  sent integer not null
);
alter table wonderjobs.notice_emails enable row level security;
revoke all on wonderjobs.notice_emails from anon, authenticated;
grant all on wonderjobs.notice_emails to service_role;

-- Takes one of today's emails: true when fewer than p_max had gone, counted in the same step.
create or replace function wonderjobs.notice_email_take(p_max integer)
returns boolean
language sql
set search_path = ''
as $$
  with taken as (
    insert into wonderjobs.notice_emails as n (day, sent) values ((now() at time zone 'utc')::date, 1)
    on conflict (day) do update set sent = n.sent + 1 where n.sent < p_max
    returning 1
  )
  select exists (select 1 from taken);
$$;
revoke all on function wonderjobs.notice_email_take(integer) from public, anon, authenticated;
grant execute on function wonderjobs.notice_email_take(integer) to service_role;
notify pgrst, 'reload schema';
