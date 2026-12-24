"use client";
import { useCallback, useEffect, useState } from "react";
import type { CourseReviews } from "@/domain/skills/reviews";

/** A course's ratings, reviews and learners: undefined while loading, null when they couldn't be read. */
export function useReviews(slug: string) {
  const [reviews, setReviews] = useState<CourseReviews | null>();
  const load = useCallback(
    () =>
      fetch(`/api/skill-up/reviews?course=${encodeURIComponent(slug)}`)
        .then((r) => (r.ok ? (r.json() as Promise<CourseReviews>) : null))
        .catch(() => null),
    [slug],
  );
  useEffect(() => {
    let off = false;
    void load().then((r) => !off && setReviews(r));
    return () => {
      off = true;
    };
  }, [load]);
  /** Asks again; what's shown stays when that fails. */
  const reload = useCallback(async () => {
    const r = await load();
    if (r) setReviews(r);
  }, [load]);
  return { reviews, reload };
}

export async function reviewPost(body: Record<string, unknown>): Promise<void> {
  const r = await fetch("/api/skill-up/reviews", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error("Check your connection and try again.");
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
}
