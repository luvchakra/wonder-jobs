"use client";
import { useId } from "react";
import { COURSE_ACCESS, MAX_PEOPLE, readEmails, type CourseAccess, type CourseSetting } from "@/domain/skills/courseControl";
import { cleanPricing, MAX_FREE_LESSONS, PRICE_LIMITS, type CoursePricing } from "@/domain/skills/coursePrice";
import type { PaidPlanId } from "@/domain/billing/plans";
import { Field, Input, Select, Textarea } from "@/components/common/Input";

export interface AccessDraft {
  access: CourseAccess;
  plan: PaidPlanId;
  /** As typed. */
  people: string;
  /** Rupees, as typed. */
  price: string;
  sale: string;
  /** As a date-and-time field gives it. */
  saleEnds: string;
  free: string;
  included: PaidPlanId | "";
}
/** An ISO time as a date-and-time field shows it, in this device's time zone. */
export const localTime = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
export function accessDraft(access: CourseAccess, s?: CourseSetting): AccessDraft {
  const p = s?.pricing;
  return { access, plan: s?.plan ?? "max", people: s?.people?.join("\n") ?? "", price: p ? String(p.price / 100) : "", sale: p?.sale ? String(p.sale / 100) : "", saleEnds: p?.saleEndsAt ? localTime(p.saleEndsAt) : "", free: String(p?.free ?? 2), included: p?.plan ?? "" };
}
const pricingOf = (d: AccessDraft): CoursePricing => ({ price: Number(d.price) * 100, ...(d.sale.trim() ? { sale: Number(d.sale) * 100, ...(d.saleEnds ? { saleEndsAt: new Date(d.saleEnds).toISOString() } : {}) } : {}), free: Number(d.free), ...(d.included ? { plan: d.included } : {}) });

/** What stops this choice being saved, if anything. */
export function accessProblem(d: AccessDraft): string | null {
  if (d.access === "buy") {
    const read = cleanPricing(pricingOf(d));
    if (!read) return `Enter a price in whole rupees, from ${PRICE_LIMITS.min} to ${PRICE_LIMITS.max.toLocaleString("en-IN")}.`;
    return d.sale.trim() && !read.sale ? "The sale price must be in whole rupees and lower than the price." : null;
  }
  if (d.access !== "people") return null;
  const { emails, wrong } = readEmails(d.people);
  if (wrong.length) return `Not an email address: ${wrong.slice(0, 3).join(", ")}`;
  if (!emails.length) return "Add at least one email address.";
  return emails.length > MAX_PEOPLE ? `Up to ${MAX_PEOPLE} people a course.` : null;
}
export const accessSetting = (d: AccessDraft): CourseSetting => ({ access: d.access, ...(d.access === "buy" ? { pricing: pricingOf(d) } : {}), ...(d.access === "plan" ? { plan: d.plan } : {}), ...(d.access === "people" ? { people: readEmails(d.people).emails } : {}) });

/** Who can open a course: everyone, those who buy it, a paid plan, chosen people, or no one but admins. */
export function AccessFields({ value, plans, payments, onChange }: { value: AccessDraft; plans: Record<PaidPlanId, string>; /** What Razorpay can take now. */ payments: "live" | "test" | null; onChange: (d: AccessDraft) => void }) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-[13px] font-medium text-ink-2">Who can open it</legend>
      {COURSE_ACCESS.map((a) => (
        <label key={a.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px]">
          <input type="radio" name={id} checked={value.access === a.id} onChange={() => onChange({ ...value, access: a.id })} className="size-5 accent-brand-600" />
          <span>
            <span className="font-medium text-ink">{a.label}</span>
            <span className="block text-[12px] text-ink-3">{a.hint}</span>
          </span>
        </label>
      ))}
      {value.access === "buy" && (
        <div className="mt-2 grid gap-4 sm:grid-cols-2">
          <Field label="Price (₹)" htmlFor={`${id}-price`} required>
            <Input id={`${id}-price`} inputMode="numeric" value={value.price} onChange={(e) => onChange({ ...value, price: e.target.value.trim() })} />
          </Field>
          <Field label="Lessons free to try" htmlFor={`${id}-free`}>
            <Select id={`${id}-free`} value={value.free} onChange={(e) => onChange({ ...value, free: e.target.value })}>
              {Array.from({ length: MAX_FREE_LESSONS + 1 }, (_, n) => (
                <option key={n} value={n}>
                  {n === 0 ? "None" : n === 1 ? "The first" : `The first ${n}`}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sale price (₹)" htmlFor={`${id}-sale`} hint="Leave empty for no sale. The price is shown struck out beside it.">
            <Input id={`${id}-sale`} inputMode="numeric" value={value.sale} onChange={(e) => onChange({ ...value, sale: e.target.value.trim() })} />
          </Field>
          {value.sale && (
            <Field label="Sale ends" htmlFor={`${id}-ends`} hint="Leave empty to end it yourself.">
              <Input id={`${id}-ends`} type="datetime-local" value={value.saleEnds} onChange={(e) => onChange({ ...value, saleEnds: e.target.value })} />
            </Field>
          )}
          <Field label="Also open on a plan" htmlFor={`${id}-included`} hint="Members on it don't pay for the course. The launch gift counts as its plan.">
            <Select id={`${id}-included`} value={value.included} onChange={(e) => onChange({ ...value, included: e.target.value as PaidPlanId | "" })}>
              <option value="">No, everyone pays</option>
              <option value="pro">
                {plans.pro} and {plans.max}
              </option>
              <option value="max">{plans.max} only</option>
            </Select>
          </Field>
          <p className="text-[13px] text-ink-3 sm:col-span-2">The site says everything is free until the day set in Billing → Plans &amp; features. A price before then goes against that.</p>
          {payments !== "live" && <p className="text-[13px] text-warning-600 sm:col-span-2">{payments === "test" ? "Razorpay is on its test keys: only admins can try buying." : "Razorpay isn't connected."} Members can&apos;t pay until its live keys are in Billing → Payments.</p>}
        </div>
      )}
      {value.access === "plan" && (
        <Select aria-label="Plan" value={value.plan} onChange={(e) => onChange({ ...value, plan: e.target.value as PaidPlanId })}>
          <option value="pro">
            {plans.pro} or {plans.max}
          </option>
          <option value="max">{plans.max} only</option>
        </Select>
      )}
      {value.access === "people" && (
        <Field label="Email addresses" className="mt-2" htmlFor={`${id}-people`} hint="The ones they sign in with. One a line, or with commas between. They aren't told; send them the link yourself.">
          <Textarea id={`${id}-people`} value={value.people} onChange={(e) => onChange({ ...value, people: e.target.value })} />
        </Field>
      )}
    </fieldset>
  );
}
