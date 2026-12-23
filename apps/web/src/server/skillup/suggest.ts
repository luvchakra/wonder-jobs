import { z } from "zod";
import type { FindPicks } from "@/domain/skills/courseCatalogue";
import { assist } from "../ai/assist";
import type { Session } from "../auth";
import { openCommunities, shownAs } from "../network/related";
import { coursesListedFor } from "./catalogue";

/**
 * Which Skill Up courses and which community go best with a search on Find, read by a model (owner, 2026-12-23: "use ai
 * to decide which courses and communities best match for entered search term and metadata of returned results"). It
 * only picks among what this member would be shown anyway: an id it wasn't given is dropped, and no word of its reply is
 * shown. The model gets the words searched, the listings' titles and skills, the courses, and public communities' names;
 * nothing about the member, and no private community. Null when no model answers: Find keeps its own word matching.
 */
export interface SuggestInput {
  query: string;
  module: string;
  listings: { title: string; skills: string[] }[];
}
const Reply = z.object({ courses: z.array(z.string().max(120)).max(12), community: z.string().max(80).nullish() });
/** More than the row shows, so one this member already took can be left out. */
const COURSES = 6;

export async function suggestFor(s: Session, input: SuggestInput): Promise<FindPicks | null> {
  const [listed, communities] = await Promise.all([coursesListedFor(s), openCommunities(s).catch(() => [])]);
  // Those with a note are seen by an admin only.
  const courses = (listed ?? []).filter((c) => !c.note);
  if (!courses.length && !communities.length) return null;
  const reply = await assist({
    task: "find_suggestions",
    instructions: `Someone searched a listings site. From the search words, the kind of listing and the listings found, work out what field and work they are interested in, then choose which of the courses given would genuinely help someone in that field, and the one community given where people in that field would talk. Judge by meaning, not by shared words: "reinsurance" is insurance and finance work; "civil engineer" is not software. The search words count most; the listings show what the words mean here. Best first, at most ${COURSES} courses; when a course comes in seasons, the first season before later ones unless the search is clearly for advanced work. Leave out anything only loosely related: an empty list, or an empty community, is a good answer. Use only the ids given. Shape: {"courses":["<course id>"],"community":"<community id or empty>"}.`,
    data: JSON.stringify({
      search: input.query,
      kind: input.module,
      listings: input.listings,
      courses: courses.map((c) => ({ id: c.slug, title: c.title, level: c.level, teaches: c.skills.slice(0, 5) })),
      communities: communities.map((c) => ({ id: c.id, name: c.name, about: c.about.slice(0, 140), topic: c.module ?? "" })),
    }),
    schema: Reply,
    maxTokens: 1000,
    timeoutMs: 12_000,
  });
  if (!reply) return null;
  const known = new Set(courses.map((c) => c.slug));
  const community = communities.find((c) => c.id === reply.community);
  return { courses: [...new Set(reply.courses)].filter((x) => known.has(x)).slice(0, COURSES), ...(community ? { community: (await shownAs(s, [community]))[0] } : {}) };
}
