"use client";
import { PLAN_RANK, type PaidPlanId } from "@/domain/billing/plans";
import { useEffect, useState } from "react";
import { Crown, CreditCard, ExternalLink, Gift, ShieldCheck } from "lucide-react";
import { Card } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { toast } from "@/components/feedback/Toast";
import { BILLING_PROVIDERS, type BillingProviderId, type ProviderAvailability } from "@/domain/billing/types";
import { formatMoney } from "@/domain/billing/format";
import { receiptHref } from "@/domain/skills/courseReceipt";
import { discountTerm } from "@/domain/billing/discounts";
import { formatDate } from "@/lib/format";
import { useBillingStore } from "@/store/billing";
import { FreeNotice } from "./FreeNotice";
import { openRazorpayCheckout, type Paid } from "./razorpayCheckout";

type CheckoutStart =
  | { provider: "stripe"; url: string }
  | { provider: "razorpay"; mode: "subscription"; url: string; subscriptionId: string; keyId: string; planLabel: string; email?: string | null }
  | { provider: "razorpay"; mode: "order"; orderId: string; amount: number; currency: string; keyId: string; planLabel: string; email?: string | null };

async function post<T>(url: string, body: unknown = {}): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}

/**
 * Plan & billing. Everything shown comes from `/api/billing`: the plan is what a signature-verified
 * Stripe / Razorpay webhook established, prices are read from the provider, and the payment list is
 * this account's slice of the billing ledger. Paying happens on the provider's own page.
 */
export function PlanCard({ returnState }: { returnState: string | null }) {
  const { data, status, load } = useBillingStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [waiting, setWaiting] = useState(returnState === "success");
  // Razorpay's window reported a payment: kept so the wait below can ask Razorpay again until the plan shows it.
  const [paidRef, setPaidRef] = useState<Paid | null>(null);

  useEffect(() => {
    void load(returnState !== null);
  }, [load, returnState]);

  // Back from checkout: the redirect proves nothing, so poll until the provider's webhook lands (or give up honestly).
  useEffect(() => {
    if (!waiting) return;
    let tries = 0;
    const id = window.setInterval(async () => {
      tries++;
      if (paidRef) await post("/api/billing/confirm", paidRef).catch(() => undefined);
      const d = await load(true);
      // Any paid plan (Pro or Max) that's paid for, not the launch gift, means the provider's webhook has landed.
      if ((d && d.plan !== "free" && !d.gift) || tries >= 10) {
        window.clearInterval(id);
        setWaiting(false);
      }
    }, 3000);
    return () => window.clearInterval(id);
  }, [waiting, load, paidRef]);

  if (status !== "ready" || !data) {
    return (
      <Card id="plan" className="mt-4 scroll-mt-20">
        <p className="text-[15px] font-semibold text-ink">Plan &amp; billing</p>
        <p className="mt-1 text-[13px] text-ink-2">{status === "error" ? "Your plan couldn't be loaded just now." : "Checking your plan…"}</p>
        {status === "error" && (
          <Button size="sm" variant="outline" className="mt-3" onClick={() => load(true)}>
            Try again
          </Button>
        )}
      </Card>
    );
  }

  const checkout = async (provider: BillingProviderId, plan: PaidPlanId = "pro") => {
    setBusy(`${provider}:${plan}`);
    let started: CheckoutStart;
    try {
      started = await post<CheckoutStart>("/api/billing/checkout", { provider, plan });
    } catch (e) {
      toast.error("Checkout couldn't start", e instanceof Error ? e.message : undefined);
      setBusy(null);
      return;
    }
    if (started.provider !== "razorpay") return window.location.assign(started.url);
    // Razorpay's own window, over this page: the candidate pays without leaving WonderWorks.
    const outcome = await openRazorpayCheckout(started);
    if (outcome.kind === "unavailable") {
      if (started.mode === "subscription") return window.location.assign(started.url);
      setBusy(null);
      return toast.error("Razorpay's checkout couldn't open", "Check your connection and try again. Nothing was charged.");
    }
    setBusy(null);
    if (outcome.kind === "closed") return toast.info("Checkout closed", "Nothing was charged. You can upgrade any time.");
    if (outcome.kind === "failed") return toast.error("The payment didn't go through", `${outcome.reason ?? "Razorpay declined it"}. Nothing was charged; try again or use another method.`);
    const paidNow = outcome.paid;
    setPaidRef(paidNow);
    setWaiting(true);
    try {
      await post("/api/billing/confirm", paidNow);
      const d = await load(true);
      if (d && d.plan !== "free") {
        setWaiting(false);
        toast.success(`Welcome to ${d.plans?.[d.plan]?.label ?? started.planLabel}`, "Your payment is confirmed and every limit has moved up.");
      }
    } catch {
      // Still confirming: the wait keeps asking Razorpay, and the webhook lands too.
    }
  };
  const portal = async () => {
    setBusy("portal");
    try {
      const { url } = await post<{ url: string }>("/api/billing/portal");
      window.location.assign(url);
    } catch (e) {
      toast.error("Couldn't open billing", e instanceof Error ? e.message : undefined);
      setBusy(null);
    }
  };
  const cancel = async () => {
    setBusy("cancel");
    try {
      await post("/api/billing/cancel", { confirm: true });
      toast.success("Cancellation requested", `Razorpay will confirm it shortly. You keep ${planLabel} until the end of the period you've paid for.`);
      setConfirmCancel(false);
      await load(true);
    } catch (e) {
      toast.error("Couldn't cancel", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const sub = data.subscription;
  const ready = data.providers.filter((p): p is Extract<ProviderAvailability, { state: "ready" }> => p.state === "ready");
  const paid = data.plan !== "free";
  const planLabel = data.plans?.[data.plan]?.label ?? (paid ? "Pro" : "Free");
  // A paid month (no renewal): another month of the same plan, or a bigger one, can be bought straight away.
  const prepaidSub = paid && !!sub?.prepaid;
  // The launch gift isn't paid for: every paid plan is listed, but can't be chosen until the gift ends (owner, 2026-12-03).
  const gift = !!data.gift && !sub;
  // While everything is free for everyone, no plan, price or payment is shown: they're published afterwards (owner,
  // 2026-12-26). An admin who switched to a smaller testing plan still sees checkout, to try it.
  const freeUntil = sub ? null : (data.freeUntil ?? null);
  const paying = !freeUntil || !!(data.testing?.allowed && data.testing.active);
  const upgrades = !paying ? [] : (["pro", "max"] as const).filter((p) => (gift || (prepaidSub ? PLAN_RANK[p] >= PLAN_RANK[data.plan] : PLAN_RANK[p] > PLAN_RANK[data.plan])) && data.plans?.[p]);
  // Razorpay without Subscriptions sells one month at a time (Standard Checkout with an order).
  const monthByMonth = ready.some((r) => r.provider === "razorpay" && r.price.ref.startsWith("order:"));
  const live = data.testing?.paymentsLive ?? ready.length > 0;
  const payWith = ready.map((r) => BILLING_PROVIDERS[r.provider].name);

  return (
    <Card id="plan" className="mt-4 scroll-mt-20">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warning-100 text-warning-600">
          <Crown className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[15px] font-semibold text-ink">Plan &amp; billing</p>
            {!freeUntil && <Badge tone={paid ? "brand" : "neutral"}>{planLabel}</Badge>}
          </div>
          {freeUntil ? (
            <FreeNotice until={freeUntil} feedbackHref="/app/feedback?from=/app/profile" className="mt-0.5 text-[13px] text-ink-2" />
          ) : (
            <p className="mt-0.5 text-[13px] text-ink-2">
              {data.reason}
              {sub && ` · confirmed by ${BILLING_PROVIDERS[sub.provider].name}`}
            </p>
          )}
        </div>
      </div>

      {gift && !freeUntil && data.until && (
        <p className="mt-3 flex items-start gap-2 rounded-[12px] bg-brand-50 px-3 py-2 text-[13px] text-brand-700" role="status">
          <Gift className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Our launch gift: {planLabel} is free until {formatDate(data.until)}. No card needed and nothing to cancel. The plans below can be chosen once it ends; until you choose one you&apos;re on {data.plans?.free?.label ?? "Free"}.</span>
        </p>
      )}
      {waiting && <p className="mt-3 rounded-[12px] bg-info-100 px-3 py-2 text-[13px] text-info-600" role="status">Payment received. Confirming it with {paidRef ? "Razorpay" : "the payment provider"}; your plan changes as soon as it does, usually within a few seconds.</p>}
      {sub && (sub.status === "past_due" || sub.status === "unpaid") && <p className="mt-3 rounded-[12px] bg-warning-100 px-3 py-2 text-[13px] text-warning-600" role="status">Your last payment didn&apos;t go through. {BILLING_PROVIDERS[sub.provider].name} retries it automatically; check the mandate or card in your {sub.provider === "razorpay" ? "UPI or bank app" : "billing portal"}.</p>}
      {prepaidSub && sub?.currentPeriodEnd && <p className="mt-3 rounded-[12px] bg-bg-soft px-3 py-2 text-[13px] text-ink-2" role="status">Paid until {formatDate(sub.currentPeriodEnd)}. Nothing renews by itself: pay for another month below whenever you like, and it starts when this one ends.</p>}
      {sub && !sub.prepaid && sub.cancelAtPeriodEnd && sub.currentPeriodEnd && <p className="mt-3 rounded-[12px] bg-bg-soft px-3 py-2 text-[13px] text-ink-2" role="status">Cancelled. You keep {planLabel} until {formatDate(sub.currentPeriodEnd)} and won&apos;t be charged again.</p>}
      {!waiting && returnState === "success" && (!paid || gift) && <p className="mt-3 rounded-[12px] bg-warning-100 px-3 py-2 text-[13px] text-warning-600" role="status">The payment provider hasn&apos;t confirmed your payment yet. If you completed it, your plan will update here once it does; you haven&apos;t been charged twice.</p>}
      {returnState === "cancelled" && !paid && <p className="mt-3 rounded-[12px] bg-bg-soft px-3 py-2 text-[13px] text-ink-2" role="status">Checkout was closed before paying. Nothing was charged.</p>}

      {paid && sub && (
        <div className="mt-3 flex flex-wrap gap-2">
          {sub.provider === "stripe" && sub.canManage && (
            <Button size="sm" variant="outline" loading={busy === "portal"} onClick={portal} iconRight={<ExternalLink className="size-3.5" aria-hidden />}>
              Manage billing on Stripe
            </Button>
          )}
          {sub.provider === "razorpay" && !sub.cancelAtPeriodEnd && (
            <Button size="sm" variant="outline" onClick={() => setConfirmCancel(true)}>
              Cancel subscription
            </Button>
          )}
        </div>
      )}

      {data.testing?.allowed && !sub && (
        <div className="mt-4 rounded-[14px] border border-dashed border-brand-300 bg-brand-50/50 p-3">
          <p className="text-[13px] font-semibold text-ink">Try a plan — testing, no payment</p>
          <p className="mt-0.5 text-[12px] text-ink-3">{live ? "Admin only: switch to see what each plan allows. Nothing is charged, and real subscriptions aren't touched." : "Switch to see exactly what each plan allows. Payments aren't connected yet, so nothing is charged."}</p>
          <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Plan for testing">
            {(["free", "pro", "max"] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={data.plan === p ? "primary" : "outline"}
                aria-pressed={data.plan === p}
                loading={busy === `test-${p}`}
                disabled={!!busy}
                onClick={async () => {
                  setBusy(`test-${p}`);
                  try {
                    await post("/api/billing/test-plan", { plan: p === "free" ? null : p });
                    await load(true);
                    toast.success(`Now testing ${data.plans?.[p]?.label ?? p}`, "Every limit in the app follows it right away.");
                  } catch (e) {
                    toast.error("Couldn't switch", e instanceof Error ? e.message : undefined);
                  } finally {
                    setBusy(null);
                  }
                }}
              >
                {data.plans?.[p]?.label ?? p}
              </Button>
            ))}
          </div>
        </div>
      )}

      {ready.length > 0 && upgrades.length > 0 && paid && sub && !prepaidSub && (
        <p className="mt-3 text-[12.5px] text-ink-3">To move to {upgrades.map((p) => data.plans[p].label).join(" or ")}, cancel {planLabel}; once it ends, upgrade here.</p>
      )}

      {ready.length > 0 && upgrades.length > 0 && !(paid && sub && !prepaidSub) && (
        <ul className="mt-4 space-y-3">
          {upgrades.map((p) => {
            const l = data.plans[p];
            const d = ready.some((r) => r.provider === "stripe") ? data.discounts?.[p] : undefined;
            const term = d ? [discountTerm(d), ready.length > 1 ? "with Stripe" : ""].filter(Boolean).join(", ") : "";
            return (
              <li key={p} className="rounded-[14px] border border-line p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[15px] font-semibold text-ink">
                    {l.label} <span className="text-[13px] font-normal text-ink-3">· {l.tagline}</span>
                  </p>
                  {d ? (
                    <p className="text-[14px] font-semibold text-ink">
                      <s className="mr-1 font-normal text-ink-3">{formatMoney(d.regularMinor, d.currency)}</s>
                      {formatMoney(d.amountMinor, d.currency)} <span className="font-normal text-ink-3">/ month{term ? ` · ${term}` : ""}</span>
                    </p>
                  ) : (
                    <p className="text-[14px] font-semibold text-ink">
                      {formatMoney(l.priceMinor, l.currency)} <span className="font-normal text-ink-3">/ month</span>
                    </p>
                  )}
                </div>
                <p className="mt-1 text-[12.5px] text-ink-2">
                  {l.scheduledSearches} scheduled search{l.scheduledSearches === 1 ? "" : "es"} across every module{l.dailySearches ? ", daily" : ", weekly"} · {l.aiDraftsPerMonth} AI drafts a month · Jobs: {l.roles} role{l.roles === 1 ? "" : "s"}, {l.resumeTemplates >= 8 ? "all" : l.resumeTemplates} résumé designs{l.keepWatch ? ", keep watch" : ""}
                  {l.applyWithWonder ? ", the WonderWorks helper" : ""}
                  {(l.highlights ?? []).map((h) => ` · ${h}`).join("")}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {ready.map(({ provider }) => (
                    <Button key={provider} size="sm" loading={busy === `${provider}:${p}`} disabled={!!busy || waiting || gift} onClick={() => checkout(provider, p)} icon={<CreditCard className="size-4" aria-hidden />}>
                      {p === data.plan && prepaidSub ? `Pay for another month of ${l.label}` : gift && ready.length === 1 ? `Choose ${l.label}` : ready.length === 1 ? `Upgrade to ${l.label}` : `${l.label} · pay with ${BILLING_PROVIDERS[provider].name}`}
                    </Button>
                  ))}
                  {ready.length === 1 && <span className="text-[12px] text-ink-3">{gift && data.until ? `After ${formatDate(data.until)} · ` : ""}{BILLING_PROVIDERS[ready[0].provider].methods} · {monthByMonth ? "one month, no auto-renewal" : "cancel any time"}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {!freeUntil && !paid && ready.length === 0 && (
        <p className="mt-3 text-[12.5px] text-ink-3">
          {data.providers.some((p) => p.state === "unavailable") ? "Payments are unavailable just now. Try again in a little while." : "Paid plans open soon."}
        </p>
      )}

      {data.payments.length > 0 && (
        <div className="mt-4">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-ink-3">Payments</p>
          <ul className="mt-1 divide-y divide-line text-[13px]">
            {data.payments.map((p, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2 py-1.5">
                <span className="text-ink-2">
                  {formatDate(p.at)} · {BILLING_PROVIDERS[p.provider].name}
                </span>
                <span className={p.kind === "payment_failed" ? "text-danger-600" : "text-ink"}>
                  {p.amount != null && p.currency ? formatMoney(p.amount, p.currency) : "—"} {p.kind === "payment_failed" ? "failed" : "paid"}
                  {p.order && (
                    <a href={receiptHref(p.order)} target="_blank" rel="noreferrer" className="ml-2 font-semibold text-brand-600 hover:underline">
                      Receipt
                    </a>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {payWith.length > 0 && (upgrades.length > 0 || !!sub) && (
        <p className="mt-4 flex items-start gap-1.5 text-[12px] text-ink-3">
          <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
          You pay in {payWith.join("'s or ")}&apos;s own secure window. WonderWorks never sees your card, UPI or bank details.
        </p>
      )}

      <Modal
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel your subscription?"
        description={`It stops at the end of the period you've already paid for: you keep ${planLabel} until then and won't be charged again. Razorpay confirms the change; until it does, this page shows your plan as it is.`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmCancel(false)}>
              Keep {planLabel}
            </Button>
            <Button variant="danger" loading={busy === "cancel"} onClick={cancel}>
              Cancel at period end
            </Button>
          </>
        }
      >
        {sub?.currentPeriodEnd && <p className="text-[13px] text-ink-2">Paid until {formatDate(sub.currentPeriodEnd)}.</p>}
      </Modal>
    </Card>
  );
}
