"use client";
import { useEffect, useMemo, useState } from "react";
import { resolveCapability } from "@/domain/automation/policy";
import type { FindPicks } from "@/domain/skills/courseCatalogue";
import { readUserCookie } from "@/lib/auth/browser";
import { useDebounced } from "@/lib/useDebounce";
import { useAutomationStore } from "@/store/automation";

/** An answer is kept half a day in this browser, so opening Find again, sorting or refining asks nothing. */
const KEEP_MS = 12 * 60 * 60_000;
const MAX = 20;
const LISTINGS = 24;
type Kept = Record<string, { at: number; picks: FindPicks }>;
/** Under the account's own prefix, so signing out removes it (`forgetLocalCopy`). */
const place = () => `${readUserCookie() ?? "none"}:wj.findpicks2`;
function read(): Kept {
  try {
    return (JSON.parse(localStorage.getItem(place()) ?? "{}") as Kept | null) ?? {};
  } catch {
    return {};
  }
}
function keep(key: string, picks: FindPicks) {
  const all = Object.entries({ ...read(), [key]: { at: Date.now(), picks } }).filter(([, v]) => Date.now() - v.at < KEEP_MS);
  try {
    localStorage.setItem(place(), JSON.stringify(Object.fromEntries(all.sort((a, b) => b[1].at - a[1].at).slice(0, MAX))));
  } catch {
    /* Full or blocked: asked again next time. */
  }
}
/** Asked in this tab, answered or not: a search the model couldn't answer isn't asked again until a reload. */
const asked = new Map<string, Promise<FindPicks | null>>();
function picksFor(key: string, body: string): Promise<FindPicks | null> {
  const had = read()[key];
  if (had && Date.now() - had.at < KEEP_MS) return Promise.resolve(had.picks);
  const id = `${place()}|${key}`;
  const going = asked.get(id);
  if (going) return going;
  const answer = fetch("/api/skill-up/suggest", { method: "POST", headers: { "content-type": "application/json" }, body })
    .then(async (r) => (r.ok ? ((await r.json()) as { picks: FindPicks | null }).picks : null))
    .then((picks) => {
      if (picks) keep(key, picks);
      return picks;
    })
    .catch(() => null);
  asked.set(id, answer);
  return answer;
}

/**
 * What a model picks for this search from its words and the listings found (`server/skillup/suggest.ts`). "waiting" until
 * it answers; undefined when it isn't asked (`ai` off, no words searched, `ai_match` doesn't run by itself) or can't say.
 */
export function usePicks({ query, module, titles, skills, settled, ai }: { query: string; module: string; titles: readonly string[]; skills: readonly string[][]; settled: boolean; ai: boolean }): FindPicks | "waiting" | undefined {
  const policy = useAutomationStore((s) => s.policy);
  const level = useAutomationStore((s) => s.defaultLevel);
  const words = query.trim().toLowerCase().slice(0, 160);
  const listings = useMemo(() => titles.slice(0, LISTINGS).map((t, i) => ({ title: t.slice(0, 120), skills: (skills[i] ?? []).slice(0, 6).map((s) => s.slice(0, 60)) })), [titles, skills]);
  const on = ai && !!words && resolveCapability("ai_match", policy, level) === "run";
  // The list's order and Refine don't change what was searched, so they ask nothing new.
  const key = `${module}|${words}|${listings.length ? 1 : 0}`;
  const ask = useDebounced(on && settled ? key : "", 600);
  const [got, setGot] = useState<{ key: string; picks: FindPicks | null }>();
  useEffect(() => {
    if (!ask || ask !== key) return;
    let live = true;
    void picksFor(key, JSON.stringify({ query: words, module, listings })).then((picks) => live && setGot({ key, picks }));
    return () => {
      live = false;
    };
  }, [ask, key, words, module, listings]);
  if (!on) return undefined;
  return got?.key === key ? (got.picks ?? undefined) : "waiting";
}
