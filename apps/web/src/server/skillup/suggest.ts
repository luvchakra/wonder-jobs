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
/** How well a course serves the search, in the model's judgement: a "loose" one is never shown. The field and uses it also writes only make it think first; they are dropped. */
const Fit = z.enum(["direct", "useful", "loose"]).catch("loose");
const Reply = z.object({
  courses: z.array(z.object({ id: z.string(), fit: Fit })).max(20),
  community: z.object({ id: z.string().nullish(), fit: Fit }).nullish().catch(null),
});
/** More than the row shows, so one this member already took can be left out. */
const COURSES = 6;

export async function suggestFor(s: Session, input: SuggestInput): Promise<FindPicks | null> {
  const [listed, communities] = await Promise.all([coursesListedFor(s), openCommunities(s).catch(() => [])]);
  // Those with a note are seen by an admin only.
  const courses = (listed ?? []).filter((c) => !c.note);
  if (!courses.length && !communities.length) return null;
  const reply = await assist({
    task: "find_suggestions",
    instructions: `Someone searched a listings site. First say in a few words what field and work the search is about, judging by the search words, the kind of listing and the listings found (they may be in any language). Then go through the courses given and judge, for someone doing or entering that work, what they would use each course for in it. Judge by meaning, never by shared words, and don't assume an interest in technology: "reinsurance" is insurance and finance work; "civil engineer" is not software. Rate each course you would consider: "direct" when it teaches that field's own work; "useful" when people in that work regularly use what it teaches, or several of the listings ask for it; "loose" when the link has to be argued for, or would hold for almost any job. Never stretch a rating to fill the list: no course at all is a good answer, and an unrelated one is the worst answer. The search words count most; the listings show what the words mean here. Best first, at most ${COURSES} courses; when a course comes in seasons, the first season before later ones unless the search is clearly for advanced work. Rate the one community given where people in that field would talk the same way, or give null. Use only the ids given. Shape: {"field":"<the field>","courses":[{"id":"<course id>","use":"<what they would use it for, a few words>","fit":"direct|useful|loose"}],"community":{"id":"<community id>","fit":"direct|useful|loose"}}.`,
    data: JSON.stringify({
      search: input.query,
      kind: input.module,
      listings: input.listings,
      courses: courses.map((c) => ({ id: c.slug, title: c.title, level: c.level, area: c.area, teaches: c.skills.slice(0, 5) })),
      communities: communities.map((c) => ({ id: c.id, name: c.name, about: c.about.slice(0, 140), topic: c.module ?? "" })),
    }),
    schema: Reply,
    maxTokens: 2000,
    timeoutMs: 15_000,
  });
  if (!reply) return null;
  const known = new Set(courses.map((c) => c.slug));
  const community = reply.community?.fit === "loose" ? undefined : communities.find((c) => c.id === reply.community?.id);
  return { courses: [...new Set(reply.courses.filter((c) => c.fit !== "loose").map((c) => c.id))].filter((x) => known.has(x)).slice(0, COURSES), ...(community ? { community: (await shownAs(s, [community]))[0] } : {}) };
}
