"use client";
import { useState } from "react";
import type { Bucket, CourseHealth, PeriodFigures } from "@/domain/skills/analytics";
import { StatusPill, type Tone } from "@/components/common/Badge";
import { Segmented } from "@/components/common/Input";
import { Stat, num } from "@/components/jobslake/ui";

export const ANALYTICS = "/platform/jobs-lake/learning-analytics";

const HEALTH: Record<CourseHealth, { label: string; tone: Tone }> = {
  working: { label: "Working well", tone: "success" },
  steady: { label: "Steady", tone: "info" },
  improve: { label: "Needs work", tone: "warning" },
  early: { label: "Too early", tone: "neutral" },
  unopened: { label: "Not started", tone: "neutral" },
};
export const Health = ({ health }: { health: CourseHealth }) => <StatusPill {...HEALTH[health]} />;

export const time = (minutes: number) => (minutes >= 60 ? `${num(Math.round(minutes / 6) / 10)} h` : `${num(minutes)} min`);
export const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** A period's figure beside the one before it. */
export function Figure({ label, of, now, before, show = num }: { label: string; of: keyof PeriodFigures; now: PeriodFigures; before: PeriodFigures | null; show?: (n: number) => string }) {
  return <Stat label={label} value={show(now[of])} hint={before ? `${show(before[of])} in the period before` : undefined} />;
}

const MEASURES = [
  { value: "learners", label: "Learners" },
  { value: "finished", label: "Lessons finished" },
  { value: "minutes", label: "Minutes" },
] as const;
type Measure = (typeof MEASURES)[number]["value"];

/** One measure at a time, a column a day (or a week); the figure under the pointer, or under focus, is written above. */
export function ActivityChart({ buckets }: { buckets: Bucket[] }) {
  const [measure, setMeasure] = useState<Measure>("learners");
  const [at, setAt] = useState<number>();
  const top = Math.max(...buckets.map((b) => b[measure]), 1);
  const label = MEASURES.find((m) => m.value === measure)!.label;
  const span = (b: Bucket) => (b.from === b.to ? day(b.from) : `${day(b.from)} – ${day(b.to)}`);
  const shown = at === undefined ? undefined : buckets[at];
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented value={measure} onChange={setMeasure} options={[...MEASURES]} label="What the chart shows" size="sm" />
        <p className="min-h-5 text-[13px] tabular-nums text-ink-2" aria-hidden>
          {shown ? `${span(shown)}: ${num(shown[measure])}` : ""}
        </p>
      </div>
      <div className="flex gap-2" aria-hidden onPointerLeave={() => setAt(undefined)}>
        <div className="flex h-40 flex-col justify-between text-right text-[11px] tabular-nums text-ink-4">
          <span>{num(top)}</span>
          <span>0</span>
        </div>
        <div className="flex h-40 min-w-0 flex-1 items-stretch border-b border-t border-line">
          {buckets.map((b, i) => (
            <div key={b.from} className="flex min-w-0 flex-1 items-end justify-center px-px" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
              {b[measure] > 0 && <span className={`block w-full max-w-6 rounded-t-[4px] ${at === i ? "bg-brand-700" : "bg-brand-500"}`} style={{ height: `${Math.max(2, (b[measure] / top) * 100)}%` }} />}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between pl-6 text-[11px] text-ink-4" aria-hidden>
        <span>{day(buckets[0].from)}</span>
        <span>{day(buckets[buckets.length - 1].to)}</span>
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {buckets.map((b) => (
            <tr key={b.from}>
              <th scope="row">{span(b)}</th>
              <td>{b[measure]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
