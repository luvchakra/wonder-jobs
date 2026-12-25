"use client";
import { Suspense, useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, ArrowUp, Plus } from "lucide-react";
import { useAskWonder, useWonderContext, type Command } from "@/lib/useAskWonder";
import { Button } from "@/components/common/Button";
import { AskTurn } from "@/components/ask/AskTurn";
import { useConversation, type Turn } from "@/components/ask/conversation";
import { resolveCapability } from "@/domain/automation/policy";
import { questionTopic } from "@/domain/wonder/question";
import { readAsk } from "@/domain/wonder/read";
import { ownReply } from "@/domain/wonder/reply";
import { readUserCookie } from "@/lib/auth/browser";
import { cn } from "@/lib/cn";
import { useHydration } from "@/store/hydration";
import { useAutomationStore } from "@/store/automation";
import { isLive, moduleById } from "@/modules/registry";
import { AskStatus } from "@/wonderworks/chrome/AskStatus";
import { ASK_HREF, ASK_TAB } from "@/wonderworks/chrome/nav";
import { closeKeyboard } from "@/wonderworks/find/parts";

/** Questions to try: the first ones are answered from the member's own data (`domain/wonder/examples.test.ts`). */
const ASK_EXAMPLES = ["What should I focus on today?", "How are my applications going?", "Which applications need attention?", "What skills am I missing?", "How do I negotiate salary?"];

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

/** Typed on a module's Find: searching there for the same words stays one press away. */
function searchThere(t: Turn) {
  const from = moduleById(t.from ?? "");
  const topic = questionTopic(t.q) || t.q;
  return from && isLive(from) && from.id !== "jobs" ? { label: `Search ${from.label} for “${topic}”`, href: `${from.routes.find}?search=${encodeURIComponent(topic)}` } : undefined;
}

/**
 * Ask Wonder, a conversation (owner, 2026-12-25: "design and implement this feature properly"). A question is answered
 * here, under the words that asked it: from the member's own data when it is about them, else by AI. Nothing asked ever
 * leaves the page by itself; only words that read as a search offer searches. `?q=`: asked on Find or in ⌘K.
 */
export default function AskWonderPage() {
  return (
    <Suspense>
      <AskWonder />
    </Suspense>
  );
}

function AskWonder() {
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("q")?.trim().slice(0, 500) ?? "";
  const from = params.get("from") ?? undefined;
  const hydrated = useHydration((h) => h.hydrated);
  const ctx = useWonderContext();
  const { user, turns: all, ask: add, answer, clear } = useConversation();
  const turns = hydrated && user === readUserCookie() ? all : [];
  const talking = turns.length > 0;
  const [q, setQ] = useState("");
  const typed = q.trim().length > 0;
  const { results, go } = useAskWonder(q, { asking: talking });
  const input = useRef<HTMLInputElement>(null);
  const last = useRef<HTMLDivElement>(null);

  const ask = (text: string, module?: string) => {
    const reading = readAsk(text);
    const own = "intent" in reading && ownReply(text, ctx, reading.intent) ? reading.intent : undefined;
    const { policy, defaultLevel } = useAutomationStore.getState();
    add(readUserCookie(), text, { own, from: module, decision: resolveCapability("ask_answer", policy, defaultLevel) });
  };
  /** What Enter and a tap do: a question is asked here, a search or a page is opened. */
  const choose = (c: Command) => {
    const text = q.trim();
    if (!text || !c.href.startsWith(`${ASK_HREF}?`)) return go(c);
    ask(text);
    setQ("");
  };
  // Asked from Find or ⌘K: answered once the member's own data is here, and the address goes back to the page's own.
  const arrive = useEffectEvent(() => {
    ask(asked, from);
    router.replace(ASK_HREF, { scroll: false });
  });
  useEffect(() => {
    if (hydrated && asked) arrive();
  }, [hydrated, asked]);
  // The newest question comes into view; with a keyboard, the box is ready for the next. Not on touch: that would raise
  // the phone's keyboard over the answer.
  const newest = turns.at(-1)?.id;
  const waiting = turns.at(-1)?.state === "waiting";
  useEffect(() => {
    if (!newest) return;
    last.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, [newest]);
  // Its answer is longer than the wait was: shown from its start, unless they have scrolled elsewhere.
  useEffect(() => {
    const top = last.current?.getBoundingClientRect().top ?? 0;
    if (newest && !waiting && top > 0 && top < window.innerHeight) last.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [newest, waiting]);

  const now = results.filter((c) => c.group === "Actions");
  const pages = results.filter((c) => c.group === "Go to");
  // A question has one thing to do, and Enter and the arrow do it: no list to choose from.
  const choices = typed && !(results[0]?.href.startsWith(`${ASK_HREF}?`) && now.length === 1 && !pages.length);

  const box = (
    <form
      key="box"
      onSubmit={(e) => {
        e.preventDefault();
        if (!typed || !results[0]) return;
        closeKeyboard();
        choose(results[0]);
      }}
      className="flex items-center gap-2 rounded-[18px] border border-line bg-surface p-1.5 pl-2 shadow-sm focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100"
    >
      <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={talking ? "Ask another question" : "Ask anything"} aria-label="Ask Wonder" maxLength={500} autoFocus={!asked && !talking} enterKeyHint="send" autoComplete="off" className="h-11 min-w-0 flex-1 bg-transparent px-2 text-[16px] text-ink outline-none placeholder:text-ink-3 md:text-[15px]" />
      <Button type="submit" aria-label="Ask" disabled={!typed} className="size-11 shrink-0 px-0" icon={<ArrowUp className="size-5" aria-hidden />} />
    </form>
  );
  const options = (
    <>
      {now.length > 0 && (
        <section aria-label={typed ? "Results" : "Right now"} className="wj-card divide-y divide-line overflow-hidden p-0">
          {now.map((c) => (
            <Row key={c.id} c={c} onGo={choose} />
          ))}
        </section>
      )}
      {typed && pages.length > 0 && (
        <section aria-label="Go to" className="mt-2 flex flex-wrap gap-1.5">
          {pages.map((c) => (
            <button key={c.id} type="button" onClick={() => go(c)} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] text-ink-2 hover:border-line-strong md:h-9">
              <c.icon className="size-3.5" aria-hidden /> {c.label}
            </button>
          ))}
        </section>
      )}
    </>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <div className={cn("flex items-center justify-between gap-3 lg:mb-3 lg:min-h-9 lg:justify-start", talking && "min-h-9")}>
        {/* Below 1024px the top bar already names the page, so there the heading is only for screen readers. */}
        <h1 className="sr-only items-center gap-2 text-[20px] font-semibold text-ink lg:not-sr-only lg:flex">
          <ASK_TAB.icon className="size-5 text-brand-600" aria-hidden /> {ASK_TAB.label}
        </h1>
        {talking && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto lg:ml-0"
            icon={<Plus className="size-4" aria-hidden />}
            onClick={() => {
              clear();
              setQ("");
            }}
          >
            New conversation
          </Button>
        )}
      </div>

      {talking ? (
        <>
          <div role="log" aria-label="Conversation" className="flex min-h-[50dvh] flex-col gap-6 pb-4">
            {turns.map((t) => (
              <div key={t.id} ref={t.id === newest ? last : undefined} className="scroll-mt-20">
                <AskTurn turn={t} ctx={ctx} there={searchThere(t)} onAnswer={() => answer(t.id)} />
              </div>
            ))}
          </div>
          <div className="sticky bottom-[var(--wj-mobile-nav-h,0px)] z-10 bg-gradient-to-t from-bg from-60% to-transparent pb-3 pt-4 md:bottom-0">
            {choices && <div className="mb-2 max-h-[40dvh] overflow-y-auto rounded-[16px] bg-bg shadow-lg">{options}</div>}
            {box}
          </div>
        </>
      ) : (
        <>
          {box}
          {!typed && (
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Try asking">
              {ASK_EXAMPLES.map((x) => (
                <button key={x} type="button" onClick={() => ask(x)} className="min-h-11 rounded-full border border-line bg-surface px-3.5 text-[13px] text-ink-2 hover:border-brand-300 hover:text-brand-700 md:min-h-9">
                  {x}
                </button>
              ))}
            </div>
          )}
          {!typed && <h2 className="mb-1.5 mt-6 px-1 text-[13px] font-semibold text-ink-2">Right now</h2>}
          {(!typed || choices) && <div className="mt-3">{options}</div>}
        </>
      )}
      <AskStatus q={q} results={results} />
    </div>
  );
}
