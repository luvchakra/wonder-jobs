"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/common/Button";
import { CourseHints } from "@/components/skillup/CourseHints";
import { resolveCapability } from "@/domain/automation/policy";
import { questionTopic, type AskReply } from "@/domain/wonder/question";
import { readUserCookie } from "@/lib/auth/browser";
import { useAutomationStore } from "@/store/automation";

/** Answers got in this tab: Back, or asking the same again, asks no model twice. A failure isn't kept. */
const got = new Map<string, AskReply>();
/** Being asked now, so one question is never two calls. */
const asking = new Map<string, Promise<AskReply>>();
function ask(key: string, question: string): Promise<AskReply> {
  const going = asking.get(key);
  if (going) return going;
  const p = fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question }) })
    .then(async (r) => {
      const d = (await r.json().catch(() => ({}))) as AskReply & { error?: string };
      if (!r.ok) throw new Error(d.error);
      if (d.answer) got.set(key, d);
      return d;
    })
    .finally(() => asking.delete(key));
  asking.set(key, p);
  return p;
}
const NO_TITLES: string[] = [];

/** The written answer to one question, and the courses that teach its topic. `ask_answer` on Ask me waits for a press. */
export function AskAnswer({ question }: { question: string }) {
  const decision = useAutomationStore((s) => resolveCapability("ask_answer", s.policy, s.defaultLevel));
  const [pressed, setPressed] = useState(false);
  const key = `${readUserCookie() ?? ""}|${question}`;
  const [reply, setReply] = useState<AskReply | undefined>(() => got.get(key));
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const wanted = decision === "run" || (decision === "ask" && pressed);
  useEffect(() => {
    if (!wanted || got.has(key)) return;
    let live = true;
    ask(key, question)
      .then((d) => live && setReply(d))
      .catch((e: unknown) => live && setError((e instanceof Error && !(e instanceof TypeError) && e.message) || "Couldn't get an answer. Check your connection."));
    return () => {
      live = false;
    };
  }, [wanted, key, question, attempt]);
  const again = useCallback(() => {
    setError(null);
    setReply(undefined);
    setAttempt((n) => n + 1);
  }, []);
  // AI is off or at its spending limit: not a failure, so nothing to try again.
  const without = !!reply && !reply.answer && !!reply.free;
  const failed = error ?? (reply && !reply.answer && !without ? "No answer came back this time." : null);
  const waiting = wanted && !reply && !error;
  return (
    <section aria-label="Answer" className="mt-3">
      <div className="wj-card p-4" aria-live="polite" aria-busy={waiting}>
        {!wanted && !reply ? (
          <Button size="sm" onClick={() => setPressed(true)}>
            Get an answer
          </Button>
        ) : failed ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] text-ink-2">{failed}</p>
            <Button size="sm" variant="secondary" onClick={again}>
              Try again
            </Button>
          </div>
        ) : without ? (
          <p className="text-[14px] text-ink-2">Written answers are paused right now. Courses on this topic and searches for it are below.</p>
        ) : reply?.answer ? (
          <>
            <div className="flex flex-col gap-2.5 text-[14.5px] leading-relaxed text-ink">
              {reply.answer
                .split(/\n+/)
                .filter((p) => p.trim())
                .map((p, i) => (
                  <p key={i} className="break-words">
                    {p}
                  </p>
                ))}
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-[12px] text-ink-3">
              {reply.source === "model" ? (
                <>
                  <Sparkles className="size-3.5" aria-hidden /> AI-generated. Check anything important.
                </>
              ) : (
                "From Help & Guide."
              )}
              {reply.section && (
                <Link href={`/help#${reply.section.id}`} className="font-semibold text-brand-600 hover:underline">
                  Read: {reply.section.title}
                </Link>
              )}
            </p>
          </>
        ) : (
          <>
            <p className="text-[14px] text-ink-2">Writing an answer…</p>
            <div aria-hidden className="mt-3 flex flex-col gap-2 motion-safe:animate-pulse">
              <span className="h-3 rounded-full bg-bg-soft" />
              <span className="h-3 w-11/12 rounded-full bg-bg-soft" />
              <span className="h-3 w-2/3 rounded-full bg-bg-soft" />
            </div>
          </>
        )}
      </div>
      {((reply?.source === "model" && !reply.section) || without) && (
        <ul className="mt-3">
          <CourseHints query={questionTopic(question)} titles={NO_TITLES} noun="jobs" module="jobs" settled ai={false} />
        </ul>
      )}
    </section>
  );
}
