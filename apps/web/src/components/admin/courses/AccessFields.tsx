"use client";
import { useId } from "react";
import { COURSE_ACCESS, MAX_PEOPLE, readEmails, type CourseAccess, type CourseSetting } from "@/domain/skills/courseControl";
import type { PaidPlanId } from "@/domain/billing/plans";
import { Field, Select, Textarea } from "@/components/common/Input";

export interface AccessDraft {
  access: CourseAccess;
  plan: PaidPlanId;
  /** As typed. */
  people: string;
}

/** What stops this choice being saved, if anything. */
export function accessProblem(d: AccessDraft): string | null {
  if (d.access !== "people") return null;
  const { emails, wrong } = readEmails(d.people);
  if (wrong.length) return `Not an email address: ${wrong.slice(0, 3).join(", ")}`;
  if (!emails.length) return "Add at least one email address.";
  return emails.length > MAX_PEOPLE ? `Up to ${MAX_PEOPLE} people a course.` : null;
}
export const accessSetting = (d: AccessDraft): CourseSetting => ({ access: d.access, ...(d.access === "plan" ? { plan: d.plan } : {}), ...(d.access === "people" ? { people: readEmails(d.people).emails } : {}) });

/** Who can open a course: everyone, a paid plan, chosen people, or no one but admins. */
export function AccessFields({ value, plans, onChange }: { value: AccessDraft; plans: Record<PaidPlanId, string>; onChange: (d: AccessDraft) => void }) {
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
