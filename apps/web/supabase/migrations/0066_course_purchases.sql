-- Skill Up courses sold one at a time (owner, 2026-12-23: "take cue from Udemy to implement the course charging model").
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
