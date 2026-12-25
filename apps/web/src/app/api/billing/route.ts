import { NextResponse } from "next/server";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { entitlement, paymentsLive, providerAvailability } from "@/server/billing/service";
import { isAdminSession } from "@/server/jobslake/access";
import { getPlansConfig } from "@/server/billing/plansConfig";
import { onTestKeys } from "@/server/billing/config";
import { freeUntilDay, limitsFor } from "@/domain/billing/plans";
import { billingStore } from "@/server/billing/store";
import { planDiscounts } from "@/server/billing/live";
import type { ProviderAvailability } from "@/domain/billing/types";
import { isPrepaid } from "@/domain/billing/prepaid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The candidate's plan and how they can pay. Prices come from Stripe / Razorpay themselves;
 * a provider without credentials reports "needs_setup" (with the variable names, never values).
 * `payments` is this account's own slice of the billing ledger: the evidence behind the plan badge.
 */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`billing:${session.tenantId}`, { capacity: 30, refillPerSec: 0.5 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests" }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  const [available, ent, ledger, config] = await Promise.all([providerAvailability(), entitlement(session.tenantId), billingStore().ledgerForTenant(session.tenantId, 50).catch(() => []), getPlansConfig()]);
  // On a provider's test keys a member can't pay (startCheckout refuses), so it isn't offered to them. While the launch
  // gift runs nothing can be bought anyway, and the plans stay listed with their buttons off.
  const admin = isAdminSession(session);
  const providers = available.map((p): ProviderAvailability => (p.state === "ready" && !admin && !ent.gift && onTestKeys(p.provider) ? { provider: p.provider, state: "needs_setup", missing: [] } : p));
  const live = await paymentsLive(config);
  const payments = ledger
    .filter((r) => r.kind === "payment_succeeded" || r.kind === "payment_failed")
    .map((r) => ({ at: r.occurredAt, provider: r.provider, kind: r.kind, amount: r.amount ?? null, currency: r.currency ?? null, ...(r.kind === "payment_succeeded" && r.outcome === "course_paid" && r.subscriptionId ? { order: r.subscriptionId } : {}) }))
    .reverse();
  // A discount is shown only when Stripe is ready and its live coupon applies to the plan's live price.
  const discounts = providers.some((p) => p.provider === "stripe" && p.state === "ready") ? await planDiscounts(config).catch(() => ({})) : {};
  const sub = ent.subscription;
  return NextResponse.json(
    {
      providers,
      plan: ent.plan,
      limits: limitsFor(ent.plan, config),
      plans: config.plans,
      discounts,
      reason: ent.reason,
      until: ent.until ?? null,
      gift: !!ent.gift,
      freeUntil: freeUntilDay(config),
      subscription: sub ? { provider: sub.provider, status: sub.status, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, currentPeriodEnd: sub.currentPeriodEnd ?? null, canManage: sub.provider === "stripe" ? !!sub.customerId : sub.status !== "canceled", prepaid: isPrepaid(sub) } : null,
      payments,
      // Pre-launch: switch plans without paying, to try each plan's limits.
      testing: { allowed: admin || !live, active: ent.reason.startsWith("Testing "), paymentsLive: live },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
