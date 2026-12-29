import type { Closest } from "@/domain/jobslake/closest";
import type { FacetValues } from "./ModuleFind";

/**
 * Find never shows an empty page while there are related results (owner, 2026-12-29: "better to show if you have the
 * results and give a message at the top that they are not the ideal fit … true for any category of find").
 */

/** What the server let go of when nothing answered the search in full: the place, some of the words, or both. */
export type { Closest } from "@/domain/jobslake/closest";

/**
 * The results Refine would hide, when it would hide them all: those that miss the fewest choices first, otherwise in the
 * order picked. `keep` is the module's own Refine (with "WonderWorks only"): the same test the list uses.
 */
export function closestToRefine<L extends { id: string }>(results: L[], values: FacetValues, keep: (list: L[], values: FacetValues) => L[]): L[] {
  const all = keep(results, {});
  const misses = new Map<string, number>();
  for (const [key, v] of Object.entries(values)) {
    if (!v) continue;
    const met = new Set(keep(all, { [key]: v }).map((l) => l.id));
    for (const l of all) {
      if (!met.has(l.id)) misses.set(l.id, (misses.get(l.id) ?? 0) + 1);
    }
  }
  return [...all].sort((a, b) => (misses.get(a.id) ?? 0) - (misses.get(b.id) ?? 0));
}

/** The one line above them (owner, 2026-12-29: "make this message much shorter, maybe a single line"); no module's word in it, so it stays one line on a phone in each. */
export const CLOSEST_LINE = "No exact matches, just the closest.";
