"use client";
import { useCallback, useEffect, useState } from "react";
import type { StudyView } from "@/domain/skills/study";

/** POST to the study route; the server's own words when it refuses. */
export async function studyPost<T>(body: Record<string, unknown>, keepalive = false): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  try {
    const r = await fetch("/api/skill-up/study", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive });
    const d = (await r.json().catch(() => ({}))) as T & { error?: string };
    return r.ok ? { ok: true, data: d } : { ok: false, status: r.status, error: d.error ?? "That didn't work. Try again." };
  } catch {
    return { ok: false, status: 0, error: "Check your connection and try again." };
  }
}

/** A course's quizzes, assignments, exam and downloads (none asked for with a null slug): undefined while loading, null when it has none, a message when they couldn't be read. */
export function useStudy(slug: string | null) {
  const [study, setStudy] = useState<StudyView | null | string>();
  const load = useCallback(async (): Promise<StudyView | null | string> => {
    if (slug === null) return null;
    try {
      const r = await fetch(`/api/skill-up/study?course=${encodeURIComponent(slug)}`);
      const d = (await r.json().catch(() => ({}))) as { study?: StudyView | null; error?: string };
      return r.ok ? (d.study ?? null) : (d.error ?? "The quizzes couldn't be opened just now.");
    } catch {
      return "Check your connection and try again.";
    }
  }, [slug]);
  useEffect(() => {
    let off = false;
    void load().then((s) => !off && setStudy(s));
    return () => {
      off = true;
    };
  }, [load]);
  const reload = useCallback(async () => setStudy(await load()), [load]);
  return { study, reload };
}

export const testHref = (slug: string, test: string) => `/app/skill-up/courses/${slug}/test/${test}`;
export const assignmentHref = (slug: string, module: number) => `/app/skill-up/courses/${slug}/assignment/${module}`;
