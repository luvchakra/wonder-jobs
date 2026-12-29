"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import type { CourseLesson } from "@/domain/skills/courses";
import { inline, type Reading, type ReadingBlock } from "@/domain/skills/reading";
import { Button } from "@/components/common/Button";
import { useLearnTime } from "@/components/skillup/learnTime";
import { BlochSpheres, ChanceBars, CircuitDrawing } from "@/components/skillup/LessonFigures";

/** Text with its **bold** and `code` parts. */
function Words({ children }: { children: string }) {
  return inline(children).map((p, i) =>
    p.as === "b" ? (
      <strong key={i} className="font-semibold text-ink">
        {p.text}
      </strong>
    ) : p.as === "code" ? (
      <code key={i} className="rounded-[5px] bg-bg-soft px-1 py-0.5 font-mono text-[0.9em] text-ink">
        {p.text}
      </code>
    ) : (
      p.text
    ),
  );
}

const watchPage = (f: () => void) => {
  document.addEventListener("visibilitychange", f);
  return () => document.removeEventListener("visibilitychange", f);
};

const box = "overflow-x-auto rounded-[14px] border border-line";

function Block({ block: b }: { block: ReadingBlock }) {
  if (typeof b === "string") return <p><Words>{b}</Words></p>;
  if ("h" in b) return <h3 className="mt-2 text-[17px] font-semibold text-ink">{b.h}</h3>;
  if ("list" in b) {
    const List = b.ordered ? "ol" : "ul";
    return (
      <List className={`flex flex-col gap-2 pl-5 ${b.ordered ? "list-decimal" : "list-disc"}`}>
        {b.list.map((t) => (
          <li key={t}>
            <Words>{t}</Words>
          </li>
        ))}
      </List>
    );
  }
  if ("formula" in b)
    return (
      <p tabIndex={0} role="group" aria-label="Formula" className={`${box} whitespace-pre bg-bg-soft px-4 py-3 text-center text-[17px] text-ink`}>
        {b.formula}
      </p>
    );
  if ("code" in b)
    return (
      <div className="overflow-hidden rounded-[14px] border border-line">
        <pre tabIndex={0} aria-label="Code" className="overflow-x-auto bg-bg-soft px-4 py-3 font-mono text-[13px] leading-relaxed text-ink">
          {b.code}
        </pre>
        {b.out && (
          <div className="border-t border-line px-4 py-3">
            <p className="mb-1 text-[12px] font-semibold text-ink-3">Prints</p>
            <pre tabIndex={0} aria-label="What the code prints" className="overflow-x-auto font-mono text-[13px] leading-snug text-ink-2">
              {b.out}
            </pre>
          </div>
        )}
      </div>
    );
  if ("table" in b) {
    const [head, ...rows] = b.table;
    return (
      <div tabIndex={0} role="group" aria-label="Table" className={box}>
        <table className="w-full border-collapse text-left text-[14px]">
          <thead className="bg-bg-soft text-ink">
            <tr>
              {head.map((c, i) => (
                <th key={i} scope="col" className="px-3 py-2 font-semibold">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {r.map((c, k) => (
                  <td key={k} className="px-3 py-2 align-top">
                    <Words>{c}</Words>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if ("bars" in b) return <ChanceBars {...b} />;
  if ("bloch" in b) return <BlochSpheres {...b} />;
  return <CircuitDrawing {...b} />;
}

/** One written lesson: its text, then questions to try before opening each answer, then the way to the next lesson. */
export function LessonReading({ course, lesson, done, last, counts = true, onDone }: { course: string; lesson: CourseLesson; done: boolean; last: boolean; /** Not while it's folded away, or while its video counts the time. */ counts?: boolean; onDone: () => void }) {
  const [reading, setReading] = useState<Reading | null>(null);
  const [error, setError] = useState("");
  const seen = useSyncExternalStore(watchPage, () => !document.hidden, () => false);
  // A page left open isn't being read: at most twice the time the lesson takes.
  useLearnTime(course, lesson.id, !!reading && seen && counts, false, lesson.seconds * 2);
  const ask = useCallback(async (): Promise<Reading | string> => {
    try {
      const r = await fetch(`/api/skill-up/courses/reading?course=${encodeURIComponent(course)}&lesson=${encodeURIComponent(lesson.id)}`);
      const d = (await r.json().catch(() => ({}))) as Partial<Reading> & { error?: string };
      return r.ok && d.blocks && d.checks ? { blocks: d.blocks, checks: d.checks } : (d.error ?? "The lesson couldn't be opened. Try again.");
    } catch {
      return "Check your connection and try again.";
    }
  }, [course, lesson.id]);
  const show = (r: Reading | string) => (typeof r === "string" ? setError(r) : setReading(r));
  useEffect(() => {
    let off = false;
    void ask().then((r) => !off && show(r));
    return () => {
      off = true;
    };
  }, [ask]);

  if (error)
    return (
      <div role="alert" className="mt-4 flex flex-col items-start gap-3 text-[14px] text-ink-2">
        <p>{error}</p>
        <Button
          variant="outline"
          onClick={() => {
            setError("");
            void ask().then(show);
          }}
        >
          Try again
        </Button>
      </div>
    );
  if (!reading)
    return (
      <p role="status" className="mt-4 flex min-h-[60dvh] items-start gap-2 text-[14px] text-ink-3">
        <Loader2 className="size-5 animate-spin" aria-hidden /> Opening the lesson…
      </p>
    );
  return (
    <>
      <div className="mt-4 flex max-w-[68ch] flex-col gap-4 text-[15px] leading-relaxed text-ink-2">
        {reading.blocks.map((b, i) => (
          <Block key={i} block={b} />
        ))}
      </div>
      <section aria-labelledby="checks" className="mt-8 max-w-[68ch]">
        <h3 id="checks" className="text-[17px] font-semibold text-ink">
          Check yourself
        </h3>
        <div className="mt-3 flex flex-col gap-2">
          {reading.checks.map((c) => (
            <details key={c.q} className="group rounded-[14px] border border-line bg-surface">
              <summary className="flex min-h-[48px] cursor-pointer list-none items-center gap-3 px-4 py-3 text-[14px] font-medium leading-snug text-ink [&::-webkit-details-marker]:hidden">
                <span className="flex-1">
                  <Words>{c.q}</Words>
                </span>
                <ChevronDown className="size-4 shrink-0 text-ink-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="border-t border-line px-4 py-3 text-[14px] leading-relaxed text-ink-2">
                <Words>{c.a}</Words>
              </p>
            </details>
          ))}
        </div>
      </section>
      {done && last ? (
        <p className="mt-6 flex items-center gap-2 text-[14px] font-medium text-success-600">
          <Check className="size-4" aria-hidden /> Lesson read
        </p>
      ) : (
        <Button className="mt-6" onClick={onDone}>
          {last ? "Finish the lesson" : done ? "Next lesson" : "Done, next lesson"}
        </Button>
      )}
    </>
  );
}
