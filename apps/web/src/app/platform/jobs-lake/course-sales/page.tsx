"use client";
import { useState } from "react";
import Link from "next/link";
import { couponCode, rupees, type Coupon, type PurchaseStatus, type Sale, type SalesReport } from "@/domain/skills/coursePrice";
import { StatusPill, type Tone } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Field, Input, Select } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { ConfirmAction, LoadError, Loading, Note, PageTitle, Panel, Stat, adminFetch, useAdmin } from "@/components/jobslake/ui";

type Data = { report: SalesReport | null; payments: "live" | "test" | null; coupons: Coupon[]; courses: { slug: string; title: string }[] };

const STATUS: Record<PurchaseStatus, [Tone, string]> = {
  created: ["neutral", "Not paid"],
  expired: ["neutral", "Not paid"],
  paid: ["success", "Paid"],
  refund_requested: ["warning", "Refund asked for"],
  refund_declined: ["success", "Paid, refund declined"],
  refunding: ["warning", "Refund not finished"],
  refunded: ["neutral", "Refunded"],
};
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

/** Admin → Courses → Sales & coupons (owner, 2026-12-23: "take cue from Udemy to implement the course charging model"). */
export default function CourseSalesPage() {
  const { data, error, reload } = useAdmin<Data>("course-sales");
  return (
    <>
      <PageTitle title="Sales & coupons" subtitle="Courses sold, refunds asked for, and coupon codes. Set a course's price under All courses → Edit." />
      {error && !data && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <Sales data={data} />}
    </>
  );
}

function Sales({ data }: { data: Data }) {
  const [report, setReport] = useState(data.report);
  const title = (slug: string) => data.courses.find((c) => c.slug === slug)?.title ?? slug;
  const answer = async (what: "refund" | "decline", orderId: string): Promise<string | null> => {
    const r = await adminFetch<{ report: SalesReport }>("course-sales", { method: "PUT", body: JSON.stringify({ do: what, orderId }) });
    if (!r.ok) return r.error.message;
    setReport(r.data.report);
    return null;
  };
  const refund = (s: Sale) => (
    <ConfirmAction
      label={s.status === "refunding" ? "Finish refund" : "Refund"}
      variant="outline"
      title={`Refund ${rupees(s.amount)}?`}
      body={`Razorpay sends ${rupees(s.amount)} back to how it was paid, and ${title(s.course)} closes for that member. This can't be undone.`}
      confirmLabel={`Refund ${rupees(s.amount)}`}
      onConfirm={() => answer("refund", s.orderId)}
    />
  );
  const row = (s: Sale, asked = false) => (
    <li key={s.orderId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <span className="min-w-0 flex-1 basis-52">
        <span className="block text-[14px] font-medium text-ink">{title(s.course)}</span>
        <span className="block break-words text-[12px] text-ink-3">
          {[rupees(s.amount), s.coupon && `coupon ${s.coupon}`, day(s.paidAt), s.orderId, s.test && "test payment", s.twice && "paid twice by the same member"].filter(Boolean).join(" · ")}
        </span>
        {asked && (
          <span className="mt-1 block text-[13px] text-ink-2">
            {s.refundReason ? `“${s.refundReason}”` : "No reason given."}
            {s.opened !== undefined && s.lessons ? ` Opened ${s.opened} of ${s.lessons} lessons.` : ""}
          </span>
        )}
      </span>
      {!asked && <StatusPill tone={STATUS[s.status][0]} label={STATUS[s.status][1]} />}
      {asked && <ConfirmAction label="Decline" variant="outline" title="Decline this refund?" body="The member keeps the course and sees that the request was declined." confirmLabel="Decline" onConfirm={() => answer("decline", s.orderId)} />}
      {s.status !== "refunded" && refund(s)}
    </li>
  );
  const asked = report?.sales.filter((s) => s.status === "refund_requested") ?? [];
  const rest = report?.sales.filter((s) => s.status !== "refund_requested") ?? [];
  return (
    <div className="flex max-w-4xl flex-col gap-4 pb-24">
      {data.payments !== "live" && (
        <Note tone="warning">
          {data.payments === "test" ? "Razorpay is on its test keys, so only admins can try buying." : "Razorpay isn't connected, so nobody can buy a course."} Add its live keys in{" "}
          <Link href="/platform/billing/payments" className="font-semibold underline">
            Payments
          </Link>
          .
        </Note>
      )}
      {!report ? (
        <Note tone="danger">Purchases can&apos;t be read. The database update for them (0065_course_purchases) may not have been run yet; until it is, no course can have a price.</Note>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Courses sold" value={report.sold} />
            <Stat label="Paid" value={rupees(report.taken)} />
            <Stat label="Refunded" value={rupees(report.refunded)} />
          </div>
          {asked.length > 0 && (
            <Panel title={`Refunds asked for (${asked.length})`}>
              <ul className="divide-y divide-line">{asked.map((s) => row(s, true))}</ul>
            </Panel>
          )}
        </>
      )}
      <Coupons data={data} title={title} />
      {report && (
        <Panel title="Purchases">
          {rest.length ? <ul className="divide-y divide-line">{rest.map((s) => row(s))}</ul> : <p className="text-[13px] text-ink-3">None yet. The latest 500 will be listed here.</p>}
        </Panel>
      )}
    </div>
  );
}

function Coupons({ data, title }: { data: Data; title: (slug: string) => string }) {
  const [coupons, setCoupons] = useState(data.coupons);
  const [adding, setAdding] = useState(false);
  const save = async (next: Coupon[]): Promise<string | null> => {
    const r = await adminFetch<{ coupons: Coupon[] }>("course-sales", { method: "PUT", body: JSON.stringify({ do: "coupons", coupons: next }) });
    if (!r.ok) return r.error.message;
    setCoupons(r.data.coupons);
    return null;
  };
  return (
    <Panel
      title="Coupons"
      action={
        <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
          Add a coupon
        </Button>
      }
    >
      {coupons.length ? (
        <ul className="divide-y divide-line">
          {coupons.map((c) => (
            <li key={c.code} className="flex flex-wrap items-center gap-3 py-2">
              <span className="min-w-0 flex-1 basis-52">
                <span className="block text-[14px] font-medium text-ink">
                  {c.code} · {c.percent}% off
                </span>
                <span className="block text-[12px] text-ink-3">{[c.courses ? c.courses.map(title).join(", ") : "Every course for sale", c.endsAt && `until ${day(c.endsAt)}`, c.maxUses && `first ${c.maxUses} purchases`].filter(Boolean).join(" · ")}</span>
              </span>
              <ConfirmAction label="Remove" variant="outline" title={`Remove ${c.code}?`} body="Nobody can use it any more. Purchases already made with it stay as they are." confirmLabel="Remove" onConfirm={() => save(coupons.filter((x) => x.code !== c.code))} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-ink-3">None. A coupon takes a percent off the full price; it doesn&apos;t add to a sale.</p>
      )}
      {adding && <AddCoupon courses={data.courses} taken={coupons.map((c) => c.code)} onClose={() => setAdding(false)} onSave={(c) => save([...coupons, c])} />}
    </Panel>
  );
}

function AddCoupon({ courses, taken, onClose, onSave }: { courses: Data["courses"]; taken: string[]; onClose: () => void; onSave: (c: Coupon) => Promise<string | null> }) {
  const [d, setD] = useState({ code: "", percent: "", course: "", ends: "", uses: "" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const edit = (change: Partial<typeof d>) => {
    setProblem(null);
    setD((x) => ({ ...x, ...change }));
  };
  const save = async () => {
    const percent = Number(d.percent);
    const uses = Number(d.uses);
    if (taken.includes(couponCode(d.code))) return setProblem("There's already a coupon with that code.");
    if (!Number.isInteger(percent) || percent < 1 || percent > 99) return setProblem("Percent off is a whole number from 1 to 99.");
    if (d.uses && (!Number.isInteger(uses) || uses < 1)) return setProblem("How many can use it is a whole number.");
    setBusy(true);
    const p = await onSave({ code: couponCode(d.code), percent, ...(d.course ? { courses: [d.course] } : {}), ...(d.ends ? { endsAt: new Date(d.ends).toISOString() } : {}), ...(d.uses ? { maxUses: uses } : {}) });
    setBusy(false);
    if (p) return setProblem(p);
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Add a coupon"
      footer={
        <Button loading={busy} disabled={busy} onClick={() => void save()}>
          Add
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" htmlFor="coupon-code" hint="Letters, numbers and hyphens.">
          <Input id="coupon-code" maxLength={24} autoCapitalize="characters" value={d.code} onChange={(e) => edit({ code: e.target.value })} />
        </Field>
        <Field label="Percent off the full price" htmlFor="coupon-percent">
          <Input id="coupon-percent" inputMode="numeric" value={d.percent} onChange={(e) => edit({ percent: e.target.value.trim() })} />
        </Field>
        <Field label="For" htmlFor="coupon-course" className="sm:col-span-2">
          <Select id="coupon-course" value={d.course} onChange={(e) => edit({ course: e.target.value })}>
            <option value="">Every course for sale</option>
            {courses.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Ends" htmlFor="coupon-ends" hint="Leave empty for no end.">
          <Input id="coupon-ends" type="datetime-local" value={d.ends} onChange={(e) => edit({ ends: e.target.value })} />
        </Field>
        <Field label="How many can use it" htmlFor="coupon-uses" hint="Leave empty for no limit.">
          <Input id="coupon-uses" inputMode="numeric" value={d.uses} onChange={(e) => edit({ uses: e.target.value.trim() })} />
        </Field>
      </div>
      {problem && (
        <p role="alert" className="mt-3 text-[13px] text-danger-600">
          {problem}
        </p>
      )}
    </Modal>
  );
}
