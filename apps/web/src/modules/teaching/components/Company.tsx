"use client";
import { DeletePost } from "@/wonderworks/owner/DeletePost";
import { useOpenNew } from "@/wonderworks/owner/useOpenNew";
import { PlaceField } from "@/wonderworks/forms/PlaceField";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Download, Plus } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { Chip, Field, Input, Select, Textarea } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";
import { Badge } from "@/components/common/Badge";
import type { OrgRole } from "@/domain/org/types";
import { OwnerWorkspace, useWorkspaces } from "@/wonderworks/owner/Workspace";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { call } from "@/wonderworks/api";
import { BOARDS, BOOKING_LABEL, COMPANY_NEXT, MAX_SLOTS, SCHOOL_MAY, slotLabel, type DemoBooking, type DemoMode, CURRENCIES, GRADE_LABEL, GRADES, gradesLabel, HOURS_LABEL, payLabel, QUALIFICATIONS, STATUS_LABEL, type Board, type Grade, type TeachingApplicationView, type TeachingPosting, type TeachingStatus } from "../domain";

type Data = { openings: TeachingPosting[]; applications: TeachingApplicationView[]; bookings: DemoBooking[]; role?: OrgRole };
const ANSWER_LABEL: Record<(typeof SCHOOL_MAY)[keyof typeof SCHOOL_MAY][number], string> = { confirmed: "Confirm", declined: "Decline", held: "Mark held", cancelled: "Cancel" };
const ACTION_LABEL: Partial<Record<TeachingStatus, string>> = { shortlisted: "Shortlist", appointed: "Appoint", closed: "Not moving forward" };
const POSTING_LABEL: Record<TeachingPosting["status"], string> = { draft: "Draft", open: "Open", closed: "Closed" };
const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * Teaching → School: a hiring workspace's teaching openings and the applications to them, on WonderWorks' owner side
 * (wonderworks/owner/Workspace.tsx, Hiring's layout). The same workspace and roles as Hiring (domain/org/permissions.ts::can,
 * checked again on the server for every action); its own form and its own data.
 */
export function TeachingCompany() {
  const params = useSearchParams();
  const workspaces = useWorkspaces();
  const { ws, may } = workspaces;
  const org = ws?.org.id ?? null;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<TeachingPosting | "new" | null>(null);
  const [offerFor, setOfferFor] = useState<TeachingApplicationView | null>(null);
  const [tab, setTab] = useState<"openings" | "applications">(params.get("tab") === "applications" ? "applications" : "openings");
  // The + button (?new=1) opens the new-entry form once posting is possible here.
  useOpenNew(!!data && may("jobs.edit"), useCallback(() => setForm("new"), []));

  const load = useCallback(() => {
    if (!org) return;
    call<Data>(`/api/m/teaching/org/${encodeURIComponent(org)}`)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [org]);
  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (id: string, status: TeachingPosting["status"]) => {
    try {
      await call(`/api/m/teaching/org/${encodeURIComponent(org!)}`, { method: "PATCH", body: { id, status } });
      load();
    } catch (e) {
      toast.error("Couldn't change it", (e as Error).message);
    }
  };
  const decide = async (id: string, status: TeachingStatus) => {
    try {
      await call(`/api/m/teaching/org/${encodeURIComponent(org!)}/applications/${id}`, { body: { status } });
      toast.success(STATUS_LABEL[status], "The teacher hears it in the app.");
      load();
    } catch (e) {
      toast.error("Couldn't move it", (e as Error).message);
    }
  };

  const answer = async (b: DemoBooking, status: (typeof SCHOOL_MAY)[keyof typeof SCHOOL_MAY][number]) => {
    try {
      await call(`/api/m/teaching/org/${encodeURIComponent(org!)}/bookings/${b.id}`, { body: { status } });
      toast.success(`Demo class ${BOOKING_LABEL[status].toLowerCase()}`, status === "held" ? undefined : "The teacher hears it in the app.");
      load();
    } catch (e) {
      toast.error("Couldn't change it", (e as Error).message);
    }
  };

  // Only a job with Demo class on can have one; the others never show the button.
  const demoJobs = new Set((data?.openings ?? []).filter((p) => p.terms.demo).map((p) => p.id));

  const tabs = [{ value: "openings" as const, label: "Openings" }, ...(may("applications.view") ? [{ value: "applications" as const, label: "Applications" }] : [])];
  const shown = tabs.some((t) => t.value === tab) ? tab : "openings";
  return (
    <OwnerWorkspace
      module="Teaching"
      intro="For schools, colleges and coaching centres: post teaching jobs teachers find on WonderWorks, and review their applications."
      noWorkspace="Set up your school or institute to post teaching jobs."
      state={{ ...workspaces, error: workspaces.error ?? error }}
      loaded={!!data}
      tabs={tabs}
      tab={shown}
      onTab={setTab}
    >
      {data && shown === "openings" && (
        <section aria-label="Openings">
          {may("jobs.edit") && (
            <Button className="mb-4" icon={<Plus className="size-4" aria-hidden />} onClick={() => setForm("new")}>
              Post a teaching job
            </Button>
          )}
          <p className="mb-3 text-[12px] text-ink-3">Open teaching jobs show up in teachers&apos; searches on WonderWorks, with your school&apos;s name.</p>
          {data.openings.length === 0 ? (
            <p className="rounded-[16px] border border-line bg-surface p-4 text-[14px] text-ink-3">No teaching jobs yet.{may("jobs.edit") ? " Post one: teachers see it once you open it." : ""}</p>
          ) : (
            <ul className="overflow-hidden rounded-[16px] border border-line bg-surface">
              {data.openings.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-3 last:border-b-0">
                  <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                    <p data-as-written="" className="truncate text-[15px] font-semibold text-ink">{p.title}</p>
                    <p className="truncate text-[12px] text-ink-3">{[p.terms.subject, gradesLabel(p.terms.grades), p.terms.hours ? HOURS_LABEL[p.terms.hours] : null, payLabel(p.terms)].filter(Boolean).join(" · ")}</p>
                  </div>
                  {p.terms.demo && <Badge tone="brand">Demo class</Badge>}
                  <Badge tone={p.status === "open" ? "success" : "neutral"}>{POSTING_LABEL[p.status]}</Badge>
                  {may("jobs.edit") && (
                    <div className="flex gap-3 text-[13px] font-medium">
                      <button type="button" className="min-h-10 text-brand-600 hover:underline" onClick={() => setForm(p)}>
                        Edit
                      </button>
                      {p.status !== "open" ? (
                        <button type="button" className="min-h-10 text-success-600 hover:underline" onClick={() => void setStatus(p.id, "open")}>
                          Open
                        </button>
                      ) : (
                        <button type="button" className="min-h-10 text-ink-3 hover:text-ink" onClick={() => void setStatus(p.id, "closed")}>
                          Close
                        </button>
                      )}
                      <DeletePost module="teaching" listingId={`ws_${p.id}`} title={p.title} onDeleted={load} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {data && shown === "applications" && (
        <section aria-label="Applications">
          {data.applications.length === 0 ? (
            <p className="rounded-[16px] border border-line bg-surface p-4 text-[14px] text-ink-3">No applications yet. Teachers&apos; applications to your open teaching jobs show here.</p>
          ) : (
            <ul className="overflow-hidden rounded-[16px] border border-line bg-surface">
              {data.applications.map((a) => (
                <li key={a.id} className="border-b border-line px-4 py-3 last:border-b-0">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p data-as-written="" className="truncate text-[15px] font-semibold text-ink">{a.name}</p>
                      <p className="truncate text-[12px] text-ink-3">
                        {a.postingTitle} · applied {relativeTime(a.appliedAt)}
                      </p>
                      <p className="text-[12.5px] text-ink-2">{[a.profile.subjects.join(", "), gradesLabel(a.profile.grades), a.profile.boards.join(", ")].filter(Boolean).join(" · ")}</p>
                      {a.profile.qualifications.length > 0 && <p className="text-[12px] text-ink-3">Holds {a.profile.qualifications.join(", ")}</p>}
                    </div>
                    <Badge tone={a.status === "appointed" ? "success" : a.status === "demo_class" || a.status === "shortlisted" ? "brand" : a.status === "applied" ? "info" : "neutral"}>{STATUS_LABEL[a.status]}</Badge>
                    {a.hasResume && (
                      <a className="grid size-9 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-bg-soft hover:text-ink" href={`/api/m/teaching/org/${encodeURIComponent(org!)}/applications/${a.id}/resume`} aria-label={`${a.name}'s résumé`}>
                        <Download className="size-4" aria-hidden />
                      </a>
                    )}
                  </div>
                  <DemoRows bookings={data.bookings.filter((b) => b.responseId === a.id)} canAnswer={may("applications.decide")} onAnswer={(b, st) => void answer(b, st)} />
                  {may("applications.decide") && COMPANY_NEXT[a.status].length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-3 text-[13px] font-medium">
                      {demoJobs.has(a.postingId) && !data.bookings.some((b) => b.responseId === a.id && (b.status === "requested" || b.status === "confirmed" || b.status === "proposed")) && (
                        <button type="button" className="min-h-10 text-brand-600 hover:underline" onClick={() => setOfferFor(a)}>
                          Offer demo-class times
                        </button>
                      )}
                      {COMPANY_NEXT[a.status].map((st) => (
                        <button key={st} type="button" className={cn("min-h-10 hover:underline", st === "shortlisted" || st === "appointed" ? "text-brand-600" : "text-ink-3 hover:text-ink")} onClick={() => void decide(a.id, st)}>
                          {ACTION_LABEL[st]}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {offerFor && org && (
        <OfferTimes
          orgId={org}
          application={offerFor}
          onClose={() => setOfferFor(null)}
          onSent={() => {
            setOfferFor(null);
            load();
          }}
        />
      )}
      {form && org && (
        <OpeningForm
          orgId={org}
          posting={form === "new" ? null : form}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            load();
          }}
        />
      )}
    </OwnerWorkspace>
  );
}

type FormState = { title: string; description: string; location: string; workMode: string; subject: string; grades: Grade[]; boards: Board[]; hours: string; requires: string[]; payMin: string; payMax: string; currency: string; payPer: string; demo: boolean };

function OpeningForm({ orgId, posting: p, onClose, onSaved }: { orgId: string; posting: TeachingPosting | null; onClose: () => void; onSaved: () => void }) {
  const t = p?.terms;
  const [f, setF] = useState<FormState>({
    title: p?.title ?? "",
    description: p?.description ?? "",
    location: p?.location ?? "",
    workMode: p?.workMode ?? "",
    subject: t?.subject ?? "",
    grades: t?.grades ?? [],
    boards: t?.boards ?? [],
    hours: t?.hours ?? "",
    requires: t?.requires ?? [],
    payMin: t?.payMin?.toString() ?? "",
    payMax: t?.payMax?.toString() ?? "",
    currency: t?.currency ?? "INR",
    payPer: t?.payPer ?? "month",
    demo: !!t?.demo,
  });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof FormState) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v.replace(/[^\d]/g, "")));
  const save = async () => {
    setBusy(true);
    try {
      const posting = { title: f.title, description: f.description, location: f.location, workMode: f.workMode || undefined, subject: f.subject, grades: f.grades, boards: f.boards, hours: f.hours || undefined, requires: f.requires, payMin: num(f.payMin), payMax: num(f.payMax), currency: f.currency, payPer: f.payPer, demo: f.demo };
      const url = `/api/m/teaching/org/${encodeURIComponent(orgId)}`;
      await (p ? call(url, { method: "PATCH", body: { id: p.id, posting } }) : call(url, { body: posting }));
      toast.success(p ? "Saved" : "Posted as a draft", p ? undefined : "Open it when it's ready for teachers.");
      onSaved();
    } catch (e) {
      toast.error("Couldn't save it", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={p ? "Edit teaching job" : "Post a teaching job"} footer={<Button full loading={busy} onClick={() => void save()}>{p ? "Save" : "Save as draft"}</Button>}>
      <div className="space-y-3">
        <Field label="Title" htmlFor="tf-title" required>
          <Input id="tf-title" value={f.title} onChange={set("title")} placeholder="PGT Physics" />
        </Field>
        <Field label="What and whom the teacher will teach" htmlFor="tf-desc" required>
          <Textarea id="tf-desc" rows={5} value={f.description} onChange={set("description")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Subject" htmlFor="tf-subject" required>
            <Input id="tf-subject" value={f.subject} onChange={set("subject")} />
          </Field>
          <Field label="Hours" htmlFor="tf-hours" required>
            <Select id="tf-hours" value={f.hours} onChange={set("hours")}>
              <option value="">Choose</option>
              {Object.entries(HOURS_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Online, hybrid or on-site" htmlFor="tf-mode" required>
            <Select id="tf-mode" value={f.workMode} onChange={set("workMode")}>
              <option value="">Choose</option>
              <option value="remote">Online</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </Select>
          </Field>
          <Field label="Where" htmlFor="tf-loc" required={f.workMode !== "remote"}>
            <PlaceField id="tf-loc" value={f.location} onChange={(v) => setF((x) => ({ ...x, location: v }))} required={f.workMode !== "remote"} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Grade levels *</legend>
          <div className="flex flex-wrap gap-1.5">
            {GRADES.map((g) => (
              <Chip key={g} active={f.grades.includes(g)} onClick={() => setF((x) => ({ ...x, grades: toggle(x.grades, g) }))}>
                {GRADE_LABEL[g]}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Board</legend>
          <div className="flex flex-wrap gap-1.5">
            {BOARDS.map((b) => (
              <Chip key={b} active={f.boards.includes(b)} onClick={() => setF((x) => ({ ...x, boards: toggle(x.boards, b) }))}>
                {b}
              </Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium text-ink-2">Asks for</legend>
          <div className="flex flex-wrap gap-1.5">
            {QUALIFICATIONS.map((q) => (
              <Chip key={q} active={f.requires.includes(q)} onClick={() => setF((x) => ({ ...x, requires: toggle(x.requires, q) }))}>
                {q}
              </Chip>
            ))}
          </div>
        </fieldset>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[12px] border border-line px-3 py-2.5">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--color-brand-600)]" checked={f.demo} onChange={(e) => setF((x) => ({ ...x, demo: e.target.checked }))} />
          <span>
            <span className="block text-[14px] font-medium text-ink">Demo class</span>
            <span className="block text-[12px] text-ink-3">Teachers see it on the job. After they apply, you offer times and they pick one.</span>
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Pay (optional)" htmlFor="tf-pmin">
            <Input id="tf-pmin" inputMode="numeric" value={f.payMin} onChange={set("payMin")} />
          </Field>
          <Field label="Up to (optional)" htmlFor="tf-pmax">
            <Input id="tf-pmax" inputMode="numeric" value={f.payMax} onChange={set("payMax")} />
          </Field>
          <Field label="Currency" htmlFor="tf-cur">
            <Select id="tf-cur" value={f.currency} onChange={set("currency")}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Per" htmlFor="tf-per">
            <Select id="tf-per" value={f.payPer} onChange={set("payPer")}>
              <option value="month">Month</option>
              <option value="hour">Hour</option>
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

/** An application's demo-class times as the school sees them, with what it may do with each now. */
function DemoRows({ bookings, canAnswer, onAnswer }: { bookings: DemoBooking[]; canAnswer: boolean; onAnswer: (b: DemoBooking, to: (typeof SCHOOL_MAY)[keyof typeof SCHOOL_MAY][number]) => void }) {
  const shown = bookings.filter((b) => b.status !== "cancelled" && b.status !== "declined");
  if (!shown.length) return null;
  return (
    <ul className="mt-2 flex flex-col gap-1.5">
      {shown.map((b) => (
        <li key={b.id} className="flex flex-wrap items-center gap-x-3 text-[12.5px]">
          <span className="text-ink-2">Demo class: {slotLabel(b)}</span>
          <Badge tone={b.status === "requested" ? "brand" : b.status === "proposed" ? "neutral" : "success"}>{BOOKING_LABEL[b.status]}</Badge>
          {canAnswer &&
            SCHOOL_MAY[b.status].map((to) => (
              <button key={to} type="button" className={cn("min-h-9 font-medium hover:underline", to === "confirmed" || to === "held" ? "text-brand-600" : "text-ink-3 hover:text-ink")} onClick={() => onAnswer(b, to)}>
                {ANSWER_LABEL[to]}
              </button>
            ))}
        </li>
      ))}
    </ul>
  );
}

type SlotForm = { at: string };

/** The school offers up to MAX_SLOTS demo-class times; the teacher picks one. Times are the school's own local time. */
function OfferTimes({ orgId, application: a, onClose, onSent }: { orgId: string; application: TeachingApplicationView; onClose: () => void; onSent: () => void }) {
  const [slots, setSlots] = useState<SlotForm[]>([{ at: "" }]);
  const [durationMin, setDuration] = useState("45");
  const [mode, setMode] = useState<DemoMode>("online");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const list = slots.filter((x) => x.at).map((x) => ({ startsAt: new Date(x.at).toISOString(), durationMin: Number(durationMin), mode, location, note }));
      await call(`/api/m/teaching/org/${encodeURIComponent(orgId)}/applications/${a.id}/demo`, { body: { slots: list } });
      toast.success("Times sent", `${a.name} picks one in the app.`);
      onSent();
    } catch (e) {
      toast.error("Couldn't send them", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Offer demo-class times" description={`${a.name} picks one of these for ${a.postingTitle}; you then confirm or decline it.`} footer={<Button full loading={busy} disabled={!slots.some((x) => x.at)} onClick={() => void send()}>Send times</Button>}>
      <div className="space-y-3">
        {slots.map((x, i) => (
          <Field key={i} label={`Time ${i + 1}`} htmlFor={`ot-${i}`} required={i === 0}>
            <Input id={`ot-${i}`} type="datetime-local" value={x.at} onChange={(e) => setSlots((list) => list.map((y, j) => (j === i ? { at: e.target.value } : y)))} />
          </Field>
        ))}
        {slots.length < MAX_SLOTS && (
          <button type="button" className="min-h-9 text-[13px] font-medium text-brand-600 hover:underline" onClick={() => setSlots((list) => [...list, { at: "" }])}>
            Add another time
          </button>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Length" htmlFor="ot-len">
            <Select id="ot-len" value={durationMin} onChange={(e) => setDuration(e.target.value)}>
              {[30, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Online or in person" htmlFor="ot-mode">
            <Select id="ot-mode" value={mode} onChange={(e) => setMode(e.target.value as DemoMode)}>
              <option value="online">Online</option>
              <option value="in_person">In person</option>
            </Select>
          </Field>
        </div>
        <Field label={mode === "online" ? "Link (optional)" : "Where"} htmlFor="ot-loc" required={mode === "in_person"}>
          <Input id="ot-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <Field label="A note (optional)" htmlFor="ot-note">
          <Textarea id="ot-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Topic, class size, what to bring" />
        </Field>
      </div>
    </Modal>
  );
}
