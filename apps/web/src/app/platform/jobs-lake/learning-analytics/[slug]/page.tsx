"use client";
import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { CourseAnalytics } from "@/domain/skills/analytics";
import { clock } from "@/domain/skills/courses";
import { ANALYTICS, Health, time } from "@/components/admin/learning/parts";
import { Badge } from "@/components/common/Badge";
import { Switch } from "@/components/common/Input";
import { LoadError, Loading, PageTitle, Panel, ResponsiveTable, Stat, num, pct, useAdmin } from "@/components/jobslake/ui";

const right = "tabular-nums text-right whitespace-nowrap";

/** One course's figures: where learners stop, how its tests go, and the questions most get wrong. */
export default function CourseAnalyticsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [admins, setAdmins] = useState(false);
  const { data, error, reload } = useAdmin<CourseAnalytics>(`learning-analytics?course=${encodeURIComponent(slug)}${admins ? "&admins=1" : ""}`);
  return (
    <>
      <Link href={ANALYTICS} className="mb-3 inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Analytics
      </Link>
      <PageTitle
        title={data?.course.title ?? "Course analytics"}
        subtitle="All time. Totals only, never who."
        actions={
          <label className="flex items-center gap-2 text-[13px] text-ink-2">
            Include admins <Switch checked={admins} onChange={setAdmins} label="Include admins" />
          </label>
        }
      />
      {error && <LoadError error={error} onRetry={reload} />}
      {!data && !error && <Loading />}
      {data && <View v={data} />}
    </>
  );
}

function View({ v }: { v: CourseAnalytics }) {
  const c = v.course;
  const most = Math.max(...v.lessons.map((l) => l.reached), 1);
  return (
    <div className="flex flex-col gap-4 pb-16">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Learners" value={num(c.learners)} hint={<Health health={c.health} />} />
        <Stat label="Finished the course" value={num(c.finished)} hint={c.learners ? pct(c.completion, 0) : undefined} />
        <Stat label="Average progress" value={pct(c.progress, 0)} />
        <Stat label="Time learning" value={c.minutes ? time(c.minutes) : "—"} />
        <Stat label="On learning paths" value={num(c.onPath)} hint={c.waiting ? `${num(c.waiting)} haven't started` : undefined} />
        <Stat label="Paused" value={num(c.paused)} />
        <Stat label="Certificates" value={num(c.certificates)} />
        <Stat label="Average assessment mark" value={pct(c.assessment.average, 0)} hint={c.assessment.tried ? `${num(c.assessment.passed)} of ${num(c.assessment.tried)} passed` : undefined} />
      </div>

      <Panel title="Lesson by lesson">
        <ResponsiveTable
          rows={v.lessons}
          rowKey={(l) => l.id}
          empty="No lessons."
          columns={[
            {
              header: "Lesson",
              cell: (l) => (
                <span className="font-medium text-ink">
                  {l.id} {l.title} {v.leaving === l.id && <Badge tone="warning">Most stop here</Badge>}
                </span>
              ),
            },
            {
              header: "Got this far",
              cell: (l) => (
                <span className="flex items-center gap-2">
                  <span className="h-2 w-24 rounded-full bg-bg-soft" aria-hidden>
                    {l.reached > 0 && <span className="block h-2 rounded-full bg-brand-500" style={{ width: `${(l.reached / most) * 100}%` }} />}
                  </span>
                  <span className="tabular-nums">{num(l.reached)}</span>
                </span>
              ),
            },
            { header: "Finished", cell: (l) => num(l.finished), className: right },
            { header: "Stopped here", cell: (l) => num(l.stopped), className: right },
            { header: "Opened", cell: (l) => num(l.opens), className: right },
            { header: "Time spent", cell: (l) => (l.spent === null ? "—" : clock(l.spent)), className: right },
            { header: "Length", cell: (l) => clock(l.seconds), className: right },
          ]}
          card={(l) => (
            <p className="text-[13px]">
              <span className="font-medium text-ink">
                {l.id} {l.title} {v.leaving === l.id && <Badge tone="warning">Most stop here</Badge>}
              </span>
              <span className="block text-[12px] text-ink-3">
                {num(l.reached)} got this far · {num(l.finished)} finished · {num(l.stopped)} stopped here · {l.spent === null ? "no time recorded" : `${clock(l.spent)} spent of ${clock(l.seconds)}`}
              </span>
            </p>
          )}
        />
        <p className="mt-2 text-[11px] text-ink-4">Stopped here: left the course on this lesson over a week ago. Opened and Time spent count from when daily figures began; Time spent is the average per learner.</p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Panel title="Tests">
          <ResponsiveTable
            rows={v.tests}
            rowKey={(t) => t.test}
            empty="Nobody has taken a test in this course yet."
            columns={[
              { header: "Test", cell: (t) => <span className="font-medium text-ink">{t.label}</span> },
              { header: "Passed", cell: (t) => `${num(t.passed)} of ${num(t.tried)}`, className: right },
              { header: "Average best", cell: (t) => pct(t.average, 0), className: right },
              { header: "Minutes", cell: (t) => (t.minutes === null ? "—" : num(Math.round(t.minutes))), className: right },
            ]}
            card={(t) => (
              <p className="text-[13px]">
                <span className="font-medium text-ink">{t.label}</span>
                <span className="block text-[12px] text-ink-3">
                  {num(t.passed)} of {num(t.tried)} passed · average best {pct(t.average, 0)}
                </span>
              </p>
            )}
          />
        </Panel>
        <Panel title="Questions most often missed">
          {!v.questions.length && <p className="py-2 text-[13px] text-ink-3">None yet. A question shows once it has been asked five times and fewer than 70% got it right.</p>}
          <ol className="divide-y divide-line">
            {v.questions.map((q, i) => (
              <li key={i} className="flex items-start justify-between gap-3 py-2.5 text-[13px] first:pt-0">
                <div className="min-w-0">
                  <p className="text-ink">{q.question ?? "The question couldn't be read just now"}</p>
                  <p className="text-[12px] text-ink-3">
                    {q.test}
                    {q.lesson && ` · taught in lesson ${q.lesson}`} · asked {num(q.asked)} times
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-ink">{pct(q.right, 0)} right</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
