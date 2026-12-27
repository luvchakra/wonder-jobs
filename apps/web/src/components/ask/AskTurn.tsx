"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/common/Button";
import { CourseHints } from "@/components/skillup/CourseHints";
import { jobsModeOf, jobsSearchHref, questionTopic } from "@/domain/wonder/question";
import { ownReply, type OwnReply, type ReplyContext } from "@/domain/wonder/reply";
import { Answer } from "./Answer";
import type { Turn } from "./conversation";

const NO_TITLES: string[] = [];

/** An answer made from the member's own data: in the same format, its links being the things it is about. */
function Own({ reply }: { reply: OwnReply }) {
  return (
    <>
      <div className="text-[14.5px] leading-relaxed text-ink">
        <Answer text={reply.text} links={reply.items} />
      </div>
      {reply.button && (
        <Button size="sm" variant="secondary" href={reply.button.href} className="mt-3">
          {reply.button.label}
        </Button>
      )}
      <p className="mt-3 text-[12px] text-ink-3">From your own WonderWorks data.</p>
    </>
  );
}

/** One question and its answer. `there`: a search of the module whose Find it was typed in. */
export function AskTurn({ turn, ctx, there, onAnswer }: { turn: Turn; ctx: ReplyContext; there?: { label: string; href: string }; onAnswer: () => void }) {
  const { q, reply, state } = turn;
  const intent = turn.own ?? reply?.go;
  const own = useMemo((): OwnReply | null => {
    if (!intent) return null;
    // A model said it's about their own data, but there is nothing of that name there.
    return ownReply(q, ctx, intent) ?? { text: intent.subject ? `I couldn't find “${intent.subject}” among your jobs.` : "I couldn't find that among your jobs.", items: [], ...(intent.subject ? { button: { label: "Search for it", href: jobsSearchHref(intent.subject, jobsModeOf(q)) } } : {}) };
  }, [q, ctx, intent]);
  const without = state === "off" || (state === "done" && !own && !reply?.answer);
  return (
    <article aria-label={q} className="flex scroll-mt-20 flex-col gap-2">
      <h2 className="max-w-[85%] self-end rounded-[16px] bg-brand-600 px-3.5 py-2 text-[14px] font-normal text-white [overflow-wrap:anywhere]">{q}</h2>
      <div className="wj-card overflow-hidden p-4" aria-busy={state === "waiting"}>
        {own ? (
          <Own reply={own} />
        ) : state === "waiting" ? (
          <>
            <p className="text-[14px] text-ink-2">Writing an answer…</p>
            <div aria-hidden className="mt-3 flex flex-col gap-2 motion-safe:animate-pulse">
              <span className="h-3 rounded-full bg-bg-soft" />
              <span className="h-3 w-11/12 rounded-full bg-bg-soft" />
              <span className="h-3 w-2/3 rounded-full bg-bg-soft" />
            </div>
          </>
        ) : state === "held" ? (
          <Button size="sm" onClick={onAnswer}>
            Get an answer
          </Button>
        ) : state === "failed" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-start">
            <p className="text-[14px] text-ink-2">{turn.error}</p>
            <Button size="sm" variant="secondary" onClick={onAnswer}>
              Try again
            </Button>
          </div>
        ) : without ? (
          <p className="text-[14px] text-ink-2">
            {state === "off" ? (
              <>
                You turned written answers off.{" "}
                <Link href="/app/automation/settings" className="font-semibold text-brand-600 hover:underline">
                  Change it in Automation
                </Link>
              </>
            ) : (
              "Written answers are paused right now. I can still answer questions about your own jobs and applications."
            )}
          </p>
        ) : (
          <>
            <div className="text-[14.5px] leading-relaxed text-ink">
              <Answer text={reply!.answer!} links={reply!.links} />
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-[12px] text-ink-3">
              {reply!.source === "model" ? (
                <>
                  <Sparkles className="size-3.5" aria-hidden /> AI-generated. Check anything important.
                </>
              ) : (
                "From Help & Guide."
              )}
              {reply!.section && (
                <Link href={`/help#${reply!.section.id}`} className="font-semibold text-brand-600 hover:underline">
                  Read: {reply!.section.title}
                </Link>
              )}
            </p>
          </>
        )}
        {there && !own && state !== "waiting" && (
          <Button size="sm" variant="secondary" href={there.href} className="mt-3">
            {there.label}
          </Button>
        )}
      </div>
      {without && (
        <ul>
          <CourseHints query={questionTopic(q)} titles={NO_TITLES} noun="jobs" module="jobs" settled ai={false} />
        </ul>
      )}
    </article>
  );
}
