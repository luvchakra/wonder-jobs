"use client";
import { ArrowDown, ArrowUp, Check, X } from "lucide-react";
import { answered, howTo, type AskedQuestion, type Response, type ReviewedQuestion } from "@/domain/skills/study";
import { inline } from "@/domain/skills/reading";
import { cn } from "@/lib/cn";

/** Text with its `code` parts, as the questions on SQL and spreadsheets have. */
export function Words({ children }: { children: string }) {
  return inline(children).map((p, i) =>
    p.as === "code" ? (
      <code key={i} className="rounded-[5px] bg-bg-soft px-1 py-0.5 font-mono text-[0.9em] text-ink">
        {p.text}
      </code>
    ) : p.as === "b" ? (
      <strong key={i}>{p.text}</strong>
    ) : (
      p.text
    ),
  );
}
const plain = (s: string) => s.replace(/`/g, "");

/** One question to answer, in whichever of the six kinds it is. */
export function QuestionInput({ q, value, onChange }: { q: AskedQuestion; value: Response | undefined; onChange: (v: Response | undefined) => void }) {
  const picks = Array.isArray(value) ? value : [];
  if (q.type === "fill")
    return (
      <label className="block">
        <span className="text-[13px] font-medium text-ink-2">Your answer</span>
        <input type="text" value={typeof value === "string" ? value : ""} maxLength={80} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => onChange(e.target.value || undefined)} className="mt-1.5 h-12 w-full max-w-md rounded-[12px] border border-line bg-surface px-4 text-[16px] text-ink outline-none focus:border-brand-500" />
      </label>
    );
  if (q.type === "match") {
    const left = q.left ?? [];
    const now = left.map((_, i) => picks[i] ?? -1);
    return (
      <ul className="flex flex-col gap-3">
        {left.map((l, i) => (
          <li key={l} className="grid gap-2 rounded-[14px] border border-line bg-surface p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:items-center">
            <span className="text-[15px] font-medium text-ink">
              <Words>{l}</Words>
            </span>
            <select
              aria-label={`Match for ${plain(l)}`}
              value={now[i]}
              onChange={(e) => {
                const next = now.map((v, j) => (j === i ? Number(e.target.value) : v));
                onChange(next.some((v) => v >= 0) ? next : undefined);
              }}
              className={cn("min-h-12 w-full min-w-0 rounded-[12px] border bg-surface px-3 text-[15px]", now[i] >= 0 ? "border-brand-500 text-ink" : "border-line text-ink-3")}
            >
              <option value={-1}>Choose…</option>
              {q.options.map((o, j) => (
                <option key={j} value={j}>
                  {plain(o)}
                </option>
              ))}
            </select>
            {/* A closed menu cuts a long choice short, so it's written out in full. */}
            {now[i] >= 0 && q.options[now[i]].length > 32 && (
              <span aria-hidden className="text-[13.5px] leading-snug text-ink-2 sm:col-start-2">
                <Words>{q.options[now[i]]}</Words>
              </span>
            )}
          </li>
        ))}
      </ul>
    );
  }
  if (q.type === "order") {
    const now = picks.length === q.options.length ? picks : q.options.map((_, i) => i);
    const move = (i: number, by: -1 | 1) => {
      const next = [...now];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      onChange(next);
    };
    return (
      <ol className="flex flex-col gap-2.5">
        {now.map((o, i) => (
          <li key={o} className={cn("flex min-h-14 items-center gap-3 rounded-[14px] border bg-surface py-1.5 pl-3 pr-1.5", picks.length ? "border-brand-300" : "border-line")}>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-100 text-[13px] font-semibold text-brand-700">{i + 1}</span>
            <span className="min-w-0 flex-1 text-[15px] leading-snug text-ink">
              <Words>{q.options[o]}</Words>
            </span>
            <button type="button" aria-label={`Move “${plain(q.options[o])}” up`} disabled={i === 0} onClick={() => move(i, -1)} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bg-soft disabled:opacity-25">
              <ArrowUp className="size-5" aria-hidden />
            </button>
            <button type="button" aria-label={`Move “${plain(q.options[o])}” down`} disabled={i === now.length - 1} onClick={() => move(i, 1)} className="-ml-1 grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bg-soft disabled:opacity-25">
              <ArrowDown className="size-5" aria-hidden />
            </button>
          </li>
        ))}
      </ol>
    );
  }
  const many = q.type === "multi";
  return (
    <div className="flex flex-col gap-2.5">
      {q.options.map((o, i) => {
        const on = picks.includes(i);
        return (
          <label key={i} className={cn("flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border bg-surface px-3.5 py-2.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500", on ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-line hover:border-brand-300")}>
            <input
              type={many ? "checkbox" : "radio"}
              name={q.id}
              checked={on}
              onChange={() => {
                const next = many ? (on ? picks.filter((x) => x !== i) : [...picks, i].sort((a, b) => a - b)) : [i];
                onChange(next.length ? next : undefined);
              }}
              className="sr-only"
            />
            <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center text-[13px] font-semibold", many ? "rounded-[8px]" : "rounded-full", on ? "bg-brand-600 text-white" : "border border-line-strong text-ink-3")}>
              {on && many ? <Check className="size-4" /> : String.fromCharCode(65 + i)}
            </span>
            <span className="min-w-0 flex-1 text-[15px] leading-snug text-ink">
              <Words>{o}</Words>
            </span>
          </label>
        );
      })}
    </div>
  );
}

export const instruction = (q: AskedQuestion) => (q.type === "multi" && q.choose ? `Choose ${["", "one", "two", "three", "four"][q.choose] ?? q.choose} answers.` : howTo(q.type));

function Line({ tone, children }: { tone: "right" | "wrong" | "plain"; children: React.ReactNode }) {
  return (
    <li className={cn("flex items-start gap-2 rounded-[10px] px-3 py-2 text-[14px] leading-snug", tone === "right" ? "bg-success-100 text-ink" : tone === "wrong" ? "bg-danger-100 text-ink" : "text-ink-2")}>
      {tone === "right" ? <Check className="mt-0.5 size-4 shrink-0 text-success-600" aria-label="Right answer" /> : tone === "wrong" ? <X className="mt-0.5 size-4 shrink-0 text-danger-600" aria-label="Your answer, wrong" /> : <span className="size-4 shrink-0" aria-hidden />}
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** A marked question: what they answered, what is right, and why. */
export function QuestionReview({ q, n }: { q: ReviewedQuestion; n: number }) {
  const given = Array.isArray(q.given) ? q.given : [];
  const state = q.mark === 1 ? "Right" : !answered(q.given) ? "Not answered" : q.mark > 0 ? "Partly right" : "Wrong";
  return (
    <article className="rounded-[16px] border border-line bg-surface p-4">
      <p className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className="font-semibold text-ink-3">Question {n}</span>
        <span className={cn("rounded-full px-2 py-0.5 font-semibold", q.mark === 1 ? "bg-success-100 text-success-600" : state === "Not answered" ? "bg-bg-soft text-ink-3" : q.mark > 0 ? "bg-warning-100 text-warning-600" : "bg-danger-100 text-danger-600")}>{state}</span>
      </p>
      <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-ink">
        <Words>{q.q}</Words>
      </h3>
      <ul className="mt-3 flex flex-col gap-1.5">
        {q.type === "fill" ? (
          <>
            {typeof q.given === "string" && q.mark !== 1 && <Line tone="wrong">{q.given}</Line>}
            <Line tone="right">{q.accept}</Line>
          </>
        ) : q.type === "match" ? (
          (q.left ?? []).map((l, i) => {
            const ok = given[i] === q.answer[i];
            return (
              <Line key={l} tone={ok ? "right" : "wrong"}>
                <strong className="font-semibold">
                  <Words>{l}</Words>:
                </strong>{" "}
                <Words>{q.options[q.answer[i]]}</Words>
                {!ok && given[i] >= 0 && (
                  <span className="block text-[13px] text-ink-3">
                    You chose: <Words>{q.options[given[i]]}</Words>
                  </span>
                )}
              </Line>
            );
          })
        ) : q.type === "order" ? (
          q.answer.map((a, i) => (
            <Line key={a} tone={given[i] === a ? "right" : "wrong"}>
              {i + 1}. <Words>{q.options[a]}</Words>
            </Line>
          ))
        ) : (
          q.options.map((o, i) => (
            <Line key={i} tone={q.answer.includes(i) ? "right" : given.includes(i) ? "wrong" : "plain"}>
              <Words>{o}</Words>
              {given.includes(i) && <span className="text-[12px] text-ink-3"> (your answer)</span>}
            </Line>
          ))
        )}
      </ul>
      <p className="mt-3 text-[14px] text-ink-2">
        <Words>{q.why}</Words> <span className="text-ink-3">Lesson {q.lesson}.</span>
      </p>
    </article>
  );
}
