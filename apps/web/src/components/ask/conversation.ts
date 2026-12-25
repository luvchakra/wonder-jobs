"use client";
import { create } from "zustand";
import type { resolveCapability } from "@/domain/automation/policy";
import type { WonderIntent } from "@/domain/wonder/intent";
import { BEFORE_CHARS, BEFORE_MAX, type AskReply } from "@/domain/wonder/question";

/** One question and what became of it. */
export interface Turn {
  id: number;
  q: string;
  /** The module whose Find it was typed in. */
  from?: string;
  /** Answered from the member's own data (`ownReply`), read fresh each time it is shown. */
  own?: WonderIntent;
  /** `held`: `ask_answer` is on Ask me, so it waits for a press. `off`: they turned written answers off. */
  state: "own" | "held" | "off" | "waiting" | "done" | "failed";
  reply?: AskReply;
  error?: string;
}

interface Conversation {
  /** Whose it is: another account in this tab starts empty. */
  user: string | null;
  turns: Turn[];
  ask: (user: string | null, q: string, how: { own?: WonderIntent; from?: string; decision: ReturnType<typeof resolveCapability> }) => void;
  /** Get an answer, or Try again. */
  answer: (id: number) => void;
  clear: () => void;
}

let next = 1;

/** Ask Wonder's conversation, kept while this tab is open and never saved: going to a job and Back finds it as it was. */
export const useConversation = create<Conversation>((set, get) => {
  const change = (id: number, to: Partial<Turn>) => set((s) => ({ turns: s.turns.map((t) => (t.id === id ? { ...t, ...to } : t)) }));
  return {
    user: null,
    turns: [],
    ask: (user, q, { own, from, decision }) => {
      const turns = get().user === user ? get().turns : [];
      // The same question again is the one already there: being answered (one call), waiting for a press, or read live.
      const last = turns.at(-1);
      if (last?.q === q && (last.state === "waiting" || last.state === "held" || last.state === "own")) return;
      const id = next++;
      set({ user, turns: [...turns, { id, q, from, own, state: own ? "own" : decision === "run" ? "waiting" : decision === "ask" ? "held" : "off" }] });
      if (!own && decision === "run") get().answer(id);
    },
    answer: async (id) => {
      const { turns, user } = get();
      const at = turns.findIndex((t) => t.id === id);
      if (at < 0) return;
      change(id, { state: "waiting", error: undefined });
      // Only what a model wrote is sent back to it: an answer from the member's own data stays here.
      const before = turns
        .slice(0, at)
        .filter((t) => t.reply?.source === "model" && t.reply.answer)
        .slice(-BEFORE_MAX)
        .map((t) => ({ q: t.q, a: t.reply!.answer!.slice(0, BEFORE_CHARS) }));
      let to: Partial<Turn>;
      try {
        const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: turns[at].q, ...(before.length ? { before } : {}) }) });
        const d = (await res.json().catch(() => ({}))) as AskReply & { error?: string };
        if (!res.ok) to = { state: "failed", error: d.error || "No answer came back this time." };
        else if (d.answer || d.free || d.go) to = { state: "done", reply: d };
        else to = { state: "failed", error: "No answer came back this time." };
      } catch {
        to = { state: "failed", error: "Couldn't get an answer. Check your connection." };
      }
      if (get().user === user) change(id, to);
    },
    clear: () => set({ turns: [] }),
  };
});
