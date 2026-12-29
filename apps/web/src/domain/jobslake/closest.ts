/**
 * The closest listings for a search nothing answered in full (owner, 2026-12-29: "better to show if you have the results
 * and give a message at the top that they are not the ideal fit"). In order: the same words in other places, some of the
 * words in the places asked, some of the words anywhere. Nothing related stays nothing: an unrelated listing is never
 * offered as close.
 */
import { corePhrase, hasTerm, hasTermOrSynonym, inPlaces, matchesLocations, matchesQuery, queryTerms, TITLE_WORDS } from "@/services/jobs/normalize";
import { homeFirst } from "./country";
import type { CanonicalOpportunity } from "./protocol";

/** What was let go: the place, some of the words, or both. */
export type Closest = "place" | "words" | "words_place";

/** Words that say nothing about what is wanted when they are all that matches. */
const WEAK = new Set(["part", "time", "full", "work", "job", "jobs", "home", "near", "best", "good", "new", "online", "free", "top"]);

type Listing = Pick<CanonicalOpportunity, "title" | "description" | "skills" | "locations" | "workplaceType" | "country" | "enrichment">;

const project = (o: Listing) => ({ title: o.title, description: o.description, tags: o.enrichment.tags, skills: o.skills, location: o.locations[0] ?? "", workMode: o.workplaceType, country: o.country });

const strong = (list: string[]) => list.filter((t) => t.length > 2 && !WEAK.has(t));
const coreOf = (text: string) => strong(queryTerms(corePhrase(text)));

/**
 * How much of the words a listing carries. A word that names a field ("marine") counts in its title, tags or skills; one
 * that only names a kind of role ("engineer") counts in the title alone, where it is what the listing is, and only as
 * itself: its synonyms ("developer") would bring in website and business development. Else every one of
 * two or more words in its description. 0 is unrelated.
 */
export function partOf(o: { title: string; description: string; skills: string[]; enrichment: { tags: string[] } }, text: string): number {
  const core = coreOf(text);
  const head = `${o.title} ${o.enrichment.tags.join(" ")} ${o.skills.join(" ")}`;
  const score = core.reduce((n, t) => n + (TITLE_WORDS.has(t) ? (hasTerm(o.title, t) ? 20 : 0) : hasTermOrSynonym(o.title, t) ? 20 : hasTermOrSynonym(head, t) ? 10 : 0), 0);
  if (score) return score + strong(queryTerms(text)).filter((t) => hasTermOrSynonym(head, t)).length;
  return core.length > 1 && core.every((t) => hasTermOrSynonym(o.description, t)) ? 5 : 0;
}

/** The words worth looking up one at a time when nothing has them all: the field's, at most two. None for a single word. */
export function wordsApart(text: string): string[] {
  const core = coreOf(text);
  const field = core.filter((t) => !TITLE_WORDS.has(t));
  return core.length > 1 ? (field.length ? field : core).slice(0, 2) : [];
}

/**
 * Really in one of the places, or remote. A search in an Indian city also takes the rest of India (`matchesLocations`), so
 * a list may hold none from the city itself: then it is the closest there is, not what was asked for.
 */
export function reallyIn(o: Listing, places: string[]): boolean {
  if (!places.length || o.workplaceType === "remote") return true;
  const j = project(o);
  return inPlaces(j, places) || inPlaces(j, places.map((p) => p.split(",")[0].trim()));
}

/** The listings that come closest, and what was let go for them; without `closest`, they answer in full. Null when none is related. */
export function closestTo<T extends Listing>(list: T[], text: string, places: string[]): { list: T[]; closest?: Closest } | null {
  const inPlace = (o: T) => matchesLocations(project(o), places);
  const words = list.filter((o) => matchesQuery(project(o), text));
  const here = words.filter(inPlace);
  if (here.length) {
    const there = here.filter((o) => reallyIn(o, places));
    return there.length ? { list: [...there, ...here.filter((o) => !there.includes(o))] } : { list: here, closest: "place" };
  }
  // A place in India: the rest of India before anywhere else.
  const near = (l: T[]) => (places.length && inPlaces({ location: places.join(", "), workMode: "onsite" }, ["India"]) ? homeFirst(l, "IN") : l);
  if (words.length) return { list: near(words), closest: "place" };
  const parts = list.map((o) => ({ o, n: partOf(o, text) })).filter((x) => x.n > 0);
  const best = (l: typeof parts) => l.sort((a, b) => b.n - a.n).map((x) => x.o);
  const partHere = parts.filter((x) => inPlace(x.o));
  if (partHere.length) return { list: best(partHere), closest: "words" };
  return parts.length ? { list: near(best(parts)), closest: places.length ? "words_place" : "words" } : null;
}
