"use client";
import { useEffect, useState } from "react";
import { COURSE_CURRENCY, REFUND_DAYS, rupees, type CourseOffer, type MyPurchase } from "@/domain/skills/coursePrice";
import { receiptHref } from "@/domain/skills/courseReceipt";
import type { Course } from "@/domain/skills/courses";
import { openRazorpayCheckout } from "@/components/billing/razorpayCheckout";
import { Button } from "@/components/common/Button";
import { Field, Input, Textarea } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { toast } from "@/components/feedback/Toast";
import { reloadCourses } from "@/components/skillup/Courses";
import { Price } from "@/components/skillup/Price";

async function post<T>(body: Record<string, unknown>): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const r = await fetch("/api/skill-up/purchases", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = (await r.json().catch(() => ({}))) as T & { error?: string };
    return r.ok ? { ok: true, data: d } : { ok: false, error: d.error ?? "That didn't work. Try again." };
  } catch {
    return { ok: false, error: "Check your connection and try again." };
  }
}
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

type Start = { state: "owned" } | { state: "pay"; orderId: string; amount: number; currency: string; keyId: string; title: string; email: string | null };

/** The course's price and one press to buy it, with room for a coupon. */
export function BuyCourse({ course, offer, code, bare }: { /** Inside a card of its own. */ bare?: boolean; course: Course; offer: CourseOffer; /** A coupon that came with the link. */ code?: string }) {
  const box = bare ? "scroll-mt-[calc(5rem+var(--tabs,0px))]" : "mb-4 max-w-xl scroll-mt-[calc(5rem+var(--tabs,0px))] rounded-[16px] border border-line bg-surface p-4";
  const [typing, setTyping] = useState(!!code);
  const [typed, setTyped] = useState(code ?? "");
  const [applied, setApplied] = useState<{ code: string; amount: number }>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState<"coupon" | "buy">();
  const [confirming, setConfirming] = useState(false);
  const amount = applied?.amount ?? offer.amount;

  const apply = async (coupon: string) => {
    setBusy("coupon");
    const r = await post<{ amount: number; coupon?: string }>({ do: "price", course: course.slug, coupon });
    setBusy(undefined);
    if (!r.ok) return setProblem(r.error);
    if (!r.data.coupon) return setProblem("Today's price is already lower than with that coupon.");
    setProblem(undefined);
    setApplied({ code: r.data.coupon, amount: r.data.amount });
    setTyping(false);
  };

  const opened = () => {
    toast.success(`${course.title} is yours`, "Every lesson is open.");
    reloadCourses();
  };
  const buy = async () => {
    setBusy("buy");
    setProblem(undefined);
    const r = await post<Start>({ do: "buy", course: course.slug, ...(applied ? { coupon: applied.code } : {}) });
    if (!r.ok) {
      setBusy(undefined);
      return setProblem(r.error);
    }
    const s = r.data;
    if (s.state === "owned") {
      setBusy(undefined);
      return opened();
    }
    const paid = await openRazorpayCheckout({ keyId: s.keyId, planLabel: s.title, description: s.title, email: s.email, orderId: s.orderId, amount: s.amount, currency: s.currency });
    if (paid.kind !== "paid") {
      setBusy(undefined);
      if (paid.kind === "unavailable") setProblem("Razorpay couldn't open. Check your connection and try again; nothing was charged.");
      if (paid.kind === "failed") setProblem(`${paid.reason ?? "The payment didn't go through"}. Try again or use another method.`);
      return;
    }
    setConfirming(true);
    // Razorpay may take a few seconds to mark the order paid.
    for (let i = 0; i < 5; i++) {
      if (i) await new Promise((f) => setTimeout(f, 3000));
      const c = await post<{ paid: boolean }>({ do: "confirm", ...paid.paid });
      if (c.ok && c.data.paid) {
        setBusy(undefined);
        return opened();
      }
    }
    setBusy(undefined);
  };

  if (confirming)
    return (
      <section id="buy" aria-label="Buy this course" className={box}>
        <p role="status" className="text-[14px] text-ink-2">
          {busy ? "Confirming your payment with Razorpay…" : "Your payment is with Razorpay. The course opens as soon as they confirm it; don't pay again."}
        </p>
        {!busy && (
          <Button variant="outline" className="mt-3" onClick={() => void buy()}>
            Check again
          </Button>
        )}
      </section>
    );
  return (
    <section id="buy" aria-label="Buy this course" className={box}>
      <Price offer={{ amount, list: offer.list }} large />
      {applied ? (
        <p className="mt-0.5 text-[13px] text-ink-3">
          With coupon {applied.code}.{" "}
          <button type="button" onClick={() => setApplied(undefined)} className="font-semibold text-brand-600 hover:underline">
            Remove
          </button>
        </p>
      ) : (
        offer.saleEndsAt && <p className="mt-0.5 text-[13px] text-ink-3">Sale ends {day(offer.saleEndsAt)}</p>
      )}
      <Button full size="lg" className="mt-3" loading={busy === "buy"} disabled={!offer.canBuy || !!busy} onClick={() => void buy()}>
        {offer.canBuy ? "Buy now" : "Payments open soon"}
      </Button>
      <p className="mt-2 text-[13px] text-ink-3">
        Pay once and keep the course. You can ask for a refund within {REFUND_DAYS} days.{offer.plan && ` Also included in ${offer.plan}.`}
      </p>
      {typing ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void apply(typed);
          }}
        >
          <Input aria-label="Coupon code" placeholder="Coupon code" autoCapitalize="characters" autoComplete="off" maxLength={24} value={typed} onChange={(e) => setTyped(e.target.value)} />
          <Button type="submit" variant="outline" loading={busy === "coupon"} disabled={!typed.trim() || !!busy}>
            Apply
          </Button>
        </form>
      ) : (
        !applied && (
          <button type="button" onClick={() => setTyping(true)} className="min-h-11 text-[13px] font-semibold text-brand-600 hover:underline">
            Have a coupon?
          </button>
        )
      )}
      {problem && (
        <p role="alert" className="mt-2 text-[13px] text-danger-600">
          {problem}
        </p>
      )}
    </section>
  );
}

/** Under a course they bought: what was paid, and a refund while one can be asked for. */
export function MyCoursePurchase({ slug }: { slug: string }) {
  const [p, setP] = useState<MyPurchase | null>(null);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  useEffect(() => {
    let off = false;
    fetch(`/api/skill-up/purchases?course=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ purchase: MyPurchase | null }>) : null))
      .then((d) => !off && setP(d?.purchase ?? null))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [slug]);
  if (!p) return null;
  const send = async () => {
    setBusy(true);
    const r = await post<{ purchase: MyPurchase }>({ do: "refund", orderId: p.orderId, reason });
    setBusy(false);
    if (!r.ok) return setProblem(r.error);
    setP(r.data.purchase);
    setAsking(false);
  };
  const said = p.status === "refund_requested" ? "Refund asked for. You keep the course until it's answered." : p.status === "refund_declined" ? "Your refund request was declined. The course stays yours." : p.status === "refunding" ? "Your refund is on its way." : p.canAsk ? `Refunds can be asked for until ${day(p.refundUntil)}.` : "";
  return (
    <section aria-label="Your purchase" className="text-[13px] text-ink-3">
      <p>
        Bought on {day(p.paidAt)} for {p.currency === COURSE_CURRENCY ? rupees(p.amount) : p.amount / 100}. {said}{" "}
        <a href={receiptHref(p.orderId)} target="_blank" rel="noreferrer" className="font-semibold text-brand-600 hover:underline">
          Receipt
        </a>
      </p>
      {p.canAsk && (
        <button type="button" onClick={() => setAsking(true)} className="min-h-11 font-semibold text-brand-600 hover:underline">
          Ask for a refund
        </button>
      )}
      {asking && (
        <Modal
          open
          onClose={() => setAsking(false)}
          title="Ask for a refund"
          footer={
            <Button loading={busy} disabled={busy} onClick={() => void send()}>
              Send request
            </Button>
          }
        >
          <p className="mb-3 text-[14px] text-ink-2">We look at each request, with how many of its lessons you&apos;ve opened. If it&apos;s agreed, {rupees(p.amount)} goes back to how you paid and the course closes.</p>
          <Field label="What went wrong? (optional)" htmlFor="refund-reason">
            <Textarea id="refund-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {problem && (
            <p role="alert" className="mt-2 text-[13px] text-danger-600">
              {problem}
            </p>
          )}
        </Modal>
      )}
    </section>
  );
}
