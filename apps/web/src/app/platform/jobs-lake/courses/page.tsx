"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { COURSE_ACCESS, accessNote, accessOf, inOrder, withSetting, type CourseAccess, type CourseControl, type CourseSetting } from "@/domain/skills/courseControl";
import { courseFacts, levelLabel } from "@/domain/skills/courseCatalogue";
import { searchCourses } from "@/domain/skills/courseSearch";
import { courseKind, type Course } from "@/domain/skills/courses";
import type { PaidPlanId } from "@/domain/billing/plans";
import { accessDraft, AccessFields, accessProblem, accessSetting, type AccessDraft } from "@/components/admin/courses/AccessFields";
import { CourseEditor } from "@/components/admin/courses/CourseEditor";
import { StatusPill, type Tone } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Input, Select } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { CourseCover } from "@/components/skillup/CourseCard";
import { LoadError, Loading, Note, PageTitle, Panel, adminFetch, useAdmin } from "@/components/jobslake/ui";

type Data = { courses: Course[]; control: CourseControl; videosReady: boolean; plans: Record<PaidPlanId, string>; payments: "live" | "test" | null };

const TONE: Record<CourseAccess, Tone> = { everyone: "success", buy: "warning", plan: "brand", people: "info", hidden: "neutral" };

/** Admin → Courses (owner, 2026-12-23: "add section for managing courses, give me full control on these courses and their accessibility to the users"). */
export default function CoursesAdminPage() {
  const { data, error, reload } = useAdmin<Data>("courses");
  return (
    <>
      <PageTitle title="Courses" subtitle="Who can open each Skill Up course, how it's described, its lessons and the order. A change reaches everyone within a minute." />
      {error && !data && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <Manager data={data} />}
    </>
  );
}

function Manager({ data }: { data: Data }) {
  const { courses, plans } = data;
  const [control, setControl] = useState(data.control);
  const [query, setQuery] = useState("");
  const [access, setAccess] = useState<CourseAccess | "">("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<string>();
  const [bulk, setBulk] = useState(false);
  const [moving, setMoving] = useState(false);
  const [message, setMessage] = useState<{ tone: "danger" | "success"; text: string }>();

  const shown = useMemo(() => inOrder(courses, control.order).map((c) => withSetting(c, control.courses[c.slug])), [courses, control]);
  const areas = useMemo(() => [...new Set(shown.map((c) => c.area))], [shown]);
  const own = useMemo(() => new Map(courses.map((c) => [c.slug, c])), [courses]);
  const accessFor = (slug: string) => accessOf(own.get(slug)!, control.courses[slug]);
  const filtering = !!query.trim() || !!access;
  const hits = searchCourses(shown, query).map((h) => h.course).filter((c) => !access || accessFor(c.slug) === access);

  const put = async (body: object, done: string): Promise<string | null> => {
    const r = await adminFetch<{ control: CourseControl }>("courses", { method: "PUT", body: JSON.stringify(body) });
    if (!r.ok) return r.error.message;
    setControl(r.data.control);
    setMessage({ tone: "success", text: done });
    return null;
  };
  const reorder = async (groups: Course[][]) => {
    setMoving(true);
    const problem = await put({ do: "order", slugs: groups.flat().map((c) => c.slug) }, "Order saved.");
    if (problem) setMessage({ tone: "danger", text: problem });
    setMoving(false);
  };
  const groups = areas.map((a) => shown.filter((c) => c.area === a));
  const swap = <T,>(list: T[], i: number, by: 1 | -1) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    return next;
  };
  const arrows = (label: string, i: number, n: number, move: (by: 1 | -1) => void) =>
    !filtering && (
      <span className="flex shrink-0">
        {([[-1, "up", ArrowUp], [1, "down", ArrowDown]] as const).map(([by, word, Icon]) => (
          <button key={word} type="button" aria-label={`Move ${label} ${word}`} disabled={moving || (by < 0 ? i === 0 : i === n - 1)} onClick={() => move(by)} className="grid size-9 place-items-center rounded-full text-ink-3 hover:bg-bg-soft hover:text-ink disabled:opacity-30">
            <Icon className="size-4" aria-hidden />
          </button>
        ))}
      </span>
    );
  const pick = (slugs: string[], on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      for (const s of slugs) if (on) next.add(s);
        else next.delete(s);
      return next;
    });
  const course = editing ? own.get(editing) : undefined;

  return (
    <div className="flex max-w-4xl flex-col gap-4 pb-24">
      {!data.videosReady && (
        <Note tone="danger">
          Members can&apos;t open video courses until the course video keys are set in <Link href="/platform/jobs-lake/platform-keys" className="font-semibold underline">Platform keys</Link>.
        </Note>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input type="search" aria-label="Search courses" placeholder="Search courses, lessons or skills" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select aria-label="Who can open it" value={access} onChange={(e) => setAccess(e.target.value as CourseAccess | "")} className="sm:w-64">
          <option value="">All ({courses.length})</option>
          {COURSE_ACCESS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label} ({courses.filter((c) => accessFor(c.slug) === a.id).length})
            </option>
          ))}
        </Select>
      </div>
      {!hits.length && <Note>No course matches.</Note>}
      {areas.map((area, g) => {
        const list = hits.filter((c) => c.area === area);
        if (!list.length) return null;
        const slugs = list.map((c) => c.slug);
        return (
          <Panel
            key={area}
            title={
              <label className="flex min-h-9 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={slugs.every((s) => picked.has(s))} onChange={(e) => pick(slugs, e.target.checked)} aria-label={`Select every course in ${area}`} className="size-5 accent-brand-600" />
                {area} ({list.length})
              </label>
            }
            action={arrows(area, g, areas.length, (by) => void reorder(swap(groups, g, by)))}
          >
            <ul className="divide-y divide-line">
              {list.map((c, i) => {
                const set = control.courses[c.slug];
                const a = accessFor(c.slug);
                return (
                  <li key={c.slug} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <input type="checkbox" checked={picked.has(c.slug)} onChange={(e) => pick([c.slug], e.target.checked)} aria-label={`Select ${c.title}`} className="size-5 shrink-0 accent-brand-600" />
                    <span className="w-20 shrink-0 overflow-hidden rounded-[8px] max-sm:hidden">
                      <CourseCover course={c} small />
                    </span>
                    <span className="min-w-0 flex-1 basis-40">
                      <Link href={`/app/skill-up/courses/${c.slug}`} className="text-[14px] font-medium text-ink hover:text-brand-700 hover:underline">
                        {c.title}
                      </Link>
                      <span className="block text-[12px] text-ink-3">
                        {levelLabel(c.level)} · {courseFacts(c)} · {{ read: "To read", watch: "Video", both: "Video and reading" }[courseKind(c)]}
                        {set?.lessonsOff?.length ? ` · ${set.lessonsOff.length} off` : ""}
                      </span>
                    </span>
                    <StatusPill tone={TONE[a]} label={a === "hidden" ? "Hidden" : [a === "everyone" ? "Everyone" : "", accessNote(own.get(c.slug)!, set, (p) => plans[p])].filter(Boolean).join(" · ")} />
                    <span className="ml-auto flex shrink-0 items-center">
                      {arrows(c.title, i, list.length, (by) => void reorder(groups.map((x, k) => (k === g ? swap(x, i, by) : x))))}
                      <Button size="sm" variant="outline" icon={<Pencil className="size-3.5" aria-hidden />} onClick={() => setEditing(c.slug)} aria-label={`Edit ${c.title}`}>
                        Edit
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        );
      })}
      {(picked.size > 0 || message) && (
        <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2.5 border-t border-line bg-bg-soft px-1 py-3">
          {picked.size > 0 && (
            <>
              <Button onClick={() => setBulk(true)}>
                Change access for {picked.size} {picked.size === 1 ? "course" : "courses"}
              </Button>
              <Button variant="outline" onClick={() => setPicked(new Set())}>
                Clear
              </Button>
            </>
          )}
          {message && (
            <span role="status">
              <Note tone={message.tone}>{message.text}</Note>
            </span>
          )}
        </div>
      )}
      {course && <CourseEditor key={course.slug} course={course} setting={control.courses[course.slug]} areas={areas} plans={plans} payments={data.payments} onClose={() => setEditing(undefined)} onSave={(setting: CourseSetting) => put({ do: "course", slug: course.slug, setting }, "Saved for everyone.")} />}
      {bulk && (
        <BulkAccess
          count={picked.size}
          plans={plans}
          payments={data.payments}
          onClose={() => setBulk(false)}
          onSave={async (setting) => {
            const problem = await put({ do: "access", slugs: [...picked], setting }, `Access changed for ${picked.size} ${picked.size === 1 ? "course" : "courses"}.`);
            if (!problem) setPicked(new Set());
            return problem;
          }}
        />
      )}
    </div>
  );
}

function BulkAccess({ count, plans, payments, onClose, onSave }: { count: number; plans: Record<PaidPlanId, string>; payments: Data["payments"]; onClose: () => void; onSave: (s: CourseSetting) => Promise<string | null> }) {
  const [draft, setDraft] = useState<AccessDraft>(() => accessDraft("everyone"));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    const wrong = accessProblem(draft);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    const p = await onSave(accessSetting(draft));
    setBusy(false);
    if (p) return setProblem(p);
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Who can open ${count === 1 ? "this course" : `these ${count} courses`}`}
      footer={
        <Button loading={busy} disabled={busy} onClick={() => void save()}>
          Save for everyone
        </Button>
      }
    >
      <AccessFields value={draft} plans={plans} payments={payments} onChange={(d) => { setProblem(null); setDraft(d); }} />
      {problem && <p role="alert" className="mt-3 text-[13px] text-danger-600">{problem}</p>}
    </Modal>
  );
}
