"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ENOUGH, PERIODS, type CourseFigures, type Finding, type GroupFigures, type SkillUpAnalytics } from "@/domain/skills/analytics";
import { ActivityChart, ANALYTICS, day, Figure, Health, time } from "@/components/admin/learning/parts";
import { Fold } from "@/components/common/Fold";
import { Segmented, Select, Switch } from "@/components/common/Input";
import { BarList, LoadError, Loading, Note, PageTitle, Panel, ResponsiveTable, num, pct, useAdmin } from "@/components/jobslake/ui";

const PERIOD_LABEL: Record<number, string> = { 7: "7 days", 30: "30 days", 90: "90 days", 365: "Year" };

/** Admin → Courses → Analytics (owner, 2026-12-23: "bring all metrics to help me understand what's working best and what can be improved"). */
export default function LearningAnalyticsPage() {
  const [days, setDays] = useState("30");
  const [admins, setAdmins] = useState(false);
  const { data, error, reload } = useAdmin<SkillUpAnalytics>(`learning-analytics?days=${days}${admins ? "&admins=1" : ""}`);
  return (
    <>
      <PageTitle
        title="Analytics"
        subtitle="How members use Skill Up. Totals only, never who."
        actions={
          <>
            <label className="flex items-center gap-2 text-[13px] text-ink-2">
              Include admins <Switch checked={admins} onChange={setAdmins} label="Include admins" />
            </label>
            <Segmented value={days} onChange={setDays} options={PERIODS.map((p) => ({ value: String(p), label: PERIOD_LABEL[p] }))} label="Period" size="sm" />
          </>
        }
      />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <View v={data} />}
    </>
  );
}

function View({ v }: { v: SkillUpAnalytics }) {
  const top = v.funnel[0].count;
  return (
    <div className="flex flex-col gap-4 pb-16">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Figure label="Learners" of="learners" now={v.now} before={v.before} />
        <Figure label="Came back another day" of="returning" now={v.now} before={v.before} />
        <Figure label="Time learning" of="minutes" now={v.now} before={v.before} show={time} />
        <Figure label="Lessons opened" of="opens" now={v.now} before={v.before} />
        <Figure label="Lessons finished" of="finished" now={v.now} before={v.before} />
        <Figure label="Tests handed in" of="tests" now={v.now} before={v.before} />
        <Figure label="Certificates" of="certificates" now={v.now} before={v.before} />
        <Figure label="Minutes per learner" of="minutes" now={{ ...v.now, minutes: v.now.learners ? Math.round(v.now.minutes / v.now.learners) : 0 }} before={v.before && { ...v.before, minutes: v.before.learners ? Math.round(v.before.minutes / v.before.learners) : 0 }} />
      </div>
      <Note>{v.since ? `Daily figures are recorded from ${day(v.since)}. Everything marked “all time” also counts what members did before that.` : "Daily figures start with the next lesson a member opens. Everything marked “all time” also counts what members did before that."}</Note>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Findings title="Working best" list={v.working} empty={`Nothing stands out yet. A course needs ${ENOUGH} learners before it's judged.`} />
        <Findings title="What to improve" list={v.improve} empty="Nothing to fix from what's recorded so far." />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <Panel title="Activity">{v.since ? <ActivityChart buckets={v.chart} /> : <p className="py-6 text-center text-[13px] text-ink-4">No activity recorded yet</p>}</Panel>
        <Panel title="From member to certificate, all time">
          <ul className="flex flex-col gap-3">
            {v.funnel.map((f) => (
              <li key={f.label}>
                <p className="flex justify-between gap-2 text-[13px]">
                  <span className="text-ink-2">{f.label}</span>
                  <span className="tabular-nums text-ink-3">
                    <span className="font-semibold text-ink">{num(f.count)}</span> · {pct(top ? f.count / top : null, 0)}
                  </span>
                </p>
                <span className="mt-1 block h-2 rounded-full bg-bg-soft" aria-hidden>
                  {f.count > 0 && <span className="block h-2 rounded-full bg-brand-500" style={{ width: `${Math.max(1, (f.count / top) * 100)}%` }} />}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Courses rows={v.courses} />
      <Compare groups={v.groups} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4 xl:items-start">
        <Panel title="Skills members want, with no course">
          <BarList rows={v.wanted} empty="None saved by two or more members yet" />
        </Panel>
        <Panel title="Topics members chose">
          {!v.interests.length && <p className="py-4 text-center text-[13px] text-ink-4">Nobody has chosen topics yet</p>}
          <ul className="flex flex-col gap-2 text-[13px]">
            {v.interests.map((i) => (
              <li key={i.key} className="flex justify-between gap-2">
                <span className="text-ink-2">{i.key}</span>
                <span className="shrink-0 tabular-nums text-ink-3">
                  <span className="font-semibold text-ink">{num(i.count)}</span> · {num(i.courses)} {i.courses === 1 ? "course" : "courses"}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="How they learn">
          <dl className="flex flex-col gap-2 text-[13px]">
            {([["On a phone or tablet", v.touch], ["Audio only", v.audio]] as const).map(([label, share]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-ink-2">{label}</dt>
                <dd className="font-semibold tabular-nums text-ink">{pct(share, 0)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[11px] text-ink-4">Of the period&apos;s learning time.</p>
        </Panel>
        <Panel title="Sharing">
          <p className="mb-3 text-[13px] text-ink-2">
            <span className="font-semibold text-ink">{num(v.sharing.shared)}</span> shared · <span className="font-semibold text-ink">{num(v.sharing.opened)}</span> opened
          </p>
          <BarList rows={v.sharing.top} empty="Nothing shared in this period" />
        </Panel>
      </div>

      <Fold title="How these are counted">
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-ink-2">
          <li>A learner is a member who opened a lesson for three seconds or more. Test accounts and our own development accounts are never counted, and admins only when you include them.</li>
          <li>Time counts while a lesson plays or is being read, not while it&apos;s paused.</li>
          <li>A lesson is finished when it&apos;s watched or read to the end, or the member marks the course as done.</li>
          <li>Working well: at least {ENOUGH} learners, and half of them finish. Needs work: fewer than one in five finish, or most fail its assessment or exam.</li>
          <li>A share counts when a member opens the share sheet, and an open when another signed-in member opens the link.</li>
          <li>Days are India time.</li>
        </ul>
      </Fold>
    </div>
  );
}

const FIX = { course: { label: "Edit course", href: "/platform/jobs-lake/courses" }, courses: { label: "All courses", href: "/platform/jobs-lake/courses" }, tests: { label: "Test rules", href: "/platform/jobs-lake/skill-up" } } as const;
function Findings({ title, list, empty }: { title: string; list: Finding[]; empty: string }) {
  return (
    <Panel title={title}>
      {!list.length && <p className="py-2 text-[13px] text-ink-3">{empty}</p>}
      <ul className="divide-y divide-line">
        {list.map((f) => {
          const to = f.slug ? { label: "See course", href: `${ANALYTICS}/${f.slug}` } : f.fix && FIX[f.fix];
          return (
            <li key={f.text} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 text-[13px]">
                <p className="font-medium text-ink">{f.text}</p>
                <p className="text-ink-3">{f.detail}</p>
              </div>
              {to && (
                <Link href={to.href} className="shrink-0 text-[13px] font-semibold text-brand-700 hover:underline">
                  {to.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const SORTS = {
  learners: { label: "Most learners", by: (r: CourseFigures) => r.learners },
  best: { label: "Best finished", by: (r: CourseFigures) => (r.completion ?? -1) * 1e6 + r.learners },
  worst: { label: "Least finished", by: (r: CourseFigures) => (r.completion === null ? -2 : 1 - r.completion) * 1e6 + r.learners },
  minutes: { label: "Most time", by: (r: CourseFigures) => r.minutes },
  onPath: { label: "Most on learning paths", by: (r: CourseFigures) => r.onPath },
} as const;
type Sort = keyof typeof SORTS;
const passed = (t: CourseFigures["exam"]) => (t.tried ? `${t.passed} of ${t.tried}` : "—");
const right = "tabular-nums text-right whitespace-nowrap";

function Courses({ rows }: { rows: CourseFigures[] }) {
  const [sort, setSort] = useState<Sort>("learners");
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => [...rows].sort((a, b) => SORTS[sort].by(b) - SORTS[sort].by(a)), [rows, sort]);
  const shown = all ? sorted : sorted.slice(0, 15);
  return (
    <Panel
      title="Courses, all time"
      action={
        <Select aria-label="Sort courses" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-52">
          {Object.entries(SORTS).map(([k, s]) => (
            <option key={k} value={k}>
              {s.label}
            </option>
          ))}
        </Select>
      }
    >
      <ResponsiveTable
        rows={shown}
        rowKey={(r) => r.slug}
        empty="No courses yet."
        columns={[
          {
            header: "Course",
            cell: (r) => (
              <Link href={`${ANALYTICS}/${r.slug}`} className="font-medium text-ink hover:underline">
                {r.title}
                {!r.open && <span className="font-normal text-ink-4"> · hidden</span>}
              </Link>
            ),
          },
          { header: "Learners", cell: (r) => num(r.learners), className: right },
          { header: "Finished", cell: (r) => pct(r.completion, 0), className: right },
          { header: "Average progress", cell: (r) => pct(r.progress, 0), className: right },
          { header: "Time", cell: (r) => (r.minutes ? time(r.minutes) : "—"), className: right },
          { header: "On paths", cell: (r) => num(r.onPath), className: right },
          { header: "Assessment passed", cell: (r) => passed(r.assessment), className: right },
          { header: "Exam passed", cell: (r) => passed(r.exam), className: right },
          { header: "", cell: (r) => <Health health={r.health} />, className: "text-right whitespace-nowrap" },
        ]}
        card={(r) => (
          <Link href={`${ANALYTICS}/${r.slug}`} className="block text-[13px]">
            <span className="flex items-start justify-between gap-2">
              <span className="font-medium text-ink">{r.title}</span>
              <Health health={r.health} />
            </span>
            <span className="mt-1 block text-[12px] text-ink-3">
              {num(r.learners)} learners · {pct(r.completion, 0)} finished · on {num(r.onPath)} paths · exam {passed(r.exam)}
            </span>
          </Link>
        )}
      />
      {rows.length > 15 && (
        <button type="button" onClick={() => setAll((x) => !x)} className="mt-2 min-h-11 text-[13px] font-semibold text-brand-700 hover:underline">
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </Panel>
  );
}

function Compare({ groups }: { groups: SkillUpAnalytics["groups"] }) {
  const [by, setBy] = useState<keyof typeof groups>("topic");
  const line = (g: GroupFigures) => `${num(g.learners)} starts · ${pct(g.completion, 0)} finished · ${time(g.minutes)}`;
  return (
    <Panel title="Compare, all time" action={<Segmented value={by} onChange={setBy} options={[{ value: "topic", label: "Topic" }, { value: "level", label: "Level" }, { value: "format", label: "Format" }]} label="Compare courses by" size="sm" />}>
      <ResponsiveTable
        rows={groups[by]}
        rowKey={(g) => g.name}
        empty="No courses yet."
        columns={[
          { header: by === "topic" ? "Topic" : by === "level" ? "Level" : "Format", cell: (g) => <span className="font-medium text-ink">{g.name}</span> },
          { header: "Courses", cell: (g) => num(g.courses), className: right },
          { header: "Course starts", cell: (g) => num(g.learners), className: right },
          { header: "Finished", cell: (g) => pct(g.completion, 0), className: right },
          { header: "Time", cell: (g) => (g.minutes ? time(g.minutes) : "—"), className: right },
        ]}
        card={(g) => (
          <p className="text-[13px]">
            <span className="font-medium text-ink">{g.name}</span>
            <span className="block text-[12px] text-ink-3">{line(g)}</span>
          </p>
        )}
      />
    </Panel>
  );
}
