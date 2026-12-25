"use client";
import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { ANSWER_ID, useAskWonder, type Command } from "@/lib/useAskWonder";
import { Input } from "@/components/common/Input";
import { AskStatus } from "@/wonderworks/chrome/AskStatus";
import { AskAnswer } from "@/components/ask/AskAnswer";
import { looksLikeQuestion, questionTopic } from "@/domain/wonder/question";
import { closeKeyboard } from "@/wonderworks/find/parts";
import { isLive, moduleById } from "@/modules/registry";
import { ASK_TAB } from "@/wonderworks/chrome/nav";

/** Questions Wonder answers from your own data (each one resolves to an action — `domain/wonder/intent.ts`). */
const ASK_EXAMPLES = ["What should I focus on today?", "How are my applications going?", "Which applications need attention?", "What skills am I missing?", "Prepare my strongest match", "Search again as Director"];

function Row({ c, onGo }: { c: Command; onGo: (c: Command) => void }) {
  const Icon = c.icon;
  return (
    <button type="button" onClick={() => onGo(c)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-600">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-medium text-ink">{c.label}</span>
        {c.hint && <span className="block truncate text-[12px] text-ink-3">{c.hint}</span>}
      </span>
      <ArrowRight className="size-4 shrink-0 text-ink-4" aria-hidden />
    </button>
  );
}

/**
 * Ask Wonder as a page, redesigned (owner, 2026-10-25): one box to ask or search; before anything is typed,
 * what needs you right now (from your own applications, matches and saved jobs) and questions to try, each a tap.
 * Typed words resolve to one of Wonder's own actions, a job search for them, or a page; a question gets a written answer
 * (`?q=`, so a question typed on Find or in ⌘K is answered here too, and Back works).
 */
export default function AskWonderPage() {
  return (
    <Suspense>
      <AskWonder />
    </Suspense>
  );
}

function AskWonder() {
  const params = useSearchParams();
  const asked = params.get("q")?.trim() ?? "";
  const [q, setQ] = useState(asked);
  // Another question asked from here, ⌘K or Back: the box follows the address.
  const [seen, setSeen] = useState(asked);
  if (seen !== asked) {
    setSeen(asked);
    setQ(asked);
  }
  const input = useRef<HTMLInputElement>(null);
  const { results, go } = useAskWonder(q);
  const typed = q.trim().length > 0;
  // Answered when they chose the answer, or asked a question their own data doesn't answer first.
  const answering = !!asked && q.trim() === asked && results.some((c) => c.id === ANSWER_ID) && (params.get("answer") === "1" || (looksLikeQuestion(asked) && results[0]?.id === ANSWER_ID));
  // Typed on a module's Find: searching there for the same words stays one press away.
  const from = moduleById(params.get("from") ?? "");
  const topic = questionTopic(asked) || asked;
  const there: Command[] = from && isLive(from) && from.id !== "jobs" && asked && q.trim() === asked ? [{ id: "search-there", label: `Search ${from.label} for “${topic}”`, href: `${from.routes.find}?search=${encodeURIComponent(topic)}`, icon: Search, group: "Actions" }] : [];
  const now = [...there, ...results.filter((c) => c.group === "Actions" && !(answering && c.id === ANSWER_ID))];
  const pages = results.filter((c) => c.group === "Go to");

  return (
    <div className="mx-auto max-w-2xl">
      {/* Below 1024px the top bar already names the page, so there the heading is only for screen readers. */}
      <h1 className="sr-only items-center gap-2 lg:not-sr-only lg:mb-2 lg:flex text-[20px] font-semibold text-ink">
        <ASK_TAB.icon className="size-5 text-brand-600" aria-hidden /> {ASK_TAB.label}
      </h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          closeKeyboard();
          if (results[0]) go(results[0]);
        }}
      >
        <Input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything, or search jobs…" aria-label="Ask Wonder" maxLength={500} autoFocus={!asked} enterKeyHint="go" />
      </form>
      {!answering && <AskStatus q={q} results={results} />}
      {answering && <AskAnswer key={asked} question={asked} />}

      {!typed && (
        <div className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Try asking">
          {ASK_EXAMPLES.map((x) => (
            <button key={x} type="button" onClick={(e) => {
                setQ(x);
                // The questions leave the page once one is picked, so a keyboard or screen reader goes back to the box. Not
                // after a tap: that would raise a phone's keyboard over the answers.
                if (e.detail === 0) input.current?.focus();
              }}
              className="h-9 shrink-0 rounded-full border border-line bg-surface px-3 text-[12.5px] text-ink-2 hover:border-brand-300 hover:text-brand-700">
              {x}
            </button>
          ))}
        </div>
      )}

      <section aria-label={answering ? "Or search" : typed ? "Results" : "Right now"} className="mt-3">
        <h2 className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">{answering ? "Or search" : typed ? "Results" : "Right now"}</h2>
        <div className="wj-card divide-y divide-line overflow-hidden p-0">
          {now.map((c) => (
            <Row key={c.id} c={c} onGo={go} />
          ))}
        </div>
      </section>

      {pages.length > 0 && (
        <section aria-label="Go to" className="mt-3">
          <h2 className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-ink-4">Go to</h2>
          <div className="flex flex-wrap gap-1.5">
            {pages.map((c) => {
              const Icon = c.icon;
              return (
                <button key={c.id} type="button" onClick={() => go(c)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] text-ink-2 hover:border-line-strong">
                  <Icon className="size-3.5" aria-hidden /> {c.label}
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
