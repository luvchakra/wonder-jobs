import type { Closest } from "@/domain/jobslake/closest";
import type { FacetValues } from "./ModuleFind";

/**
 * Find never shows an empty page while there are related results (owner, 2026-12-29: "better to show if you have the
 * results and give a message at the top that they are not the ideal fit … true for any category of find").
 */

/** What the server let go of when nothing answered the search in full: the place, some of the words, or both. */
export type { Closest } from "@/domain/jobslake/closest";

export interface Near<L> {
  list: L[];
  /** Each Refine choice some of them don't meet, and how many don't; the most missed first. */
  missed: { key: string; count: number }[];
}

/**
 * The results Refine would hide, when it would hide them all: those that miss the fewest choices first, otherwise in the
 * order picked. `keep` is the module's own Refine (with "WonderWorks only"): the same test the list uses.
 */
export function closestToRefine<L extends { id: string }>(results: L[], values: FacetValues, keep: (list: L[], values: FacetValues) => L[]): Near<L> {
  const all = keep(results, {});
  const misses = new Map<string, number>();
  const missed: Near<L>["missed"] = [];
  for (const [key, v] of Object.entries(values)) {
    if (!v) continue;
    const met = new Set(keep(all, { [key]: v }).map((l) => l.id));
    let count = 0;
    for (const l of all) {
      if (met.has(l.id)) continue;
      count++;
      misses.set(l.id, (misses.get(l.id) ?? 0) + 1);
    }
    if (count) missed.push({ key, count });
  }
  return { list: [...all].sort((a, b) => (misses.get(a.id) ?? 0) - (misses.get(b.id) ?? 0)), missed: missed.sort((a, b) => b.count - a.count) };
}

/** The line above them: what they don't meet, and that they may not be an ideal fit. */
export function closestLine(p: { noun: string; query: string; places: string[]; closest?: Closest; missed?: { label: string; count: number }[] }): { title: string; body: string } {
  const words = p.query ? ` for “${p.query}”` : "";
  const where = p.places.length ? ` in ${p.places.join(", ")}` : "";
  const unmet = p.missed?.length ? `Not met in Refine: ${p.missed.map((m) => `${m.label} (${m.count.toLocaleString("en-IN")})`).join(", ")}.` : "";
  const what =
    p.closest === "place"
      ? "They're in other places"
      : p.closest === "words"
        ? "They match only part of what you searched"
        : p.closest === "words_place"
          ? "They match only part of what you searched, and are in other places"
          : "";
  return {
    title: p.closest ? `No ${p.noun} found${words}${where}. These are the closest.` : `No ${p.noun} meet everything you picked in Refine. These are the closest.`,
    body: [what ? `${what}, so they may not be an ideal fit.` : "They may not be an ideal fit.", unmet].filter(Boolean).join(" "),
  };
}
