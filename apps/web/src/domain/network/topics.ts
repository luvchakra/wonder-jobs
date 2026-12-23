import { INTERESTS, interestLabel } from "@/domain/skills/courseCatalogue";
import type { InterestId } from "@/domain/skills/courses";

/**
 * What ties a community to Find and to Skill Up (owner, 2026-12-23: "interlink communities feature with find and courses
 * for people to network on these topics seamlessly"): the topics both share, Skill Up's own. A community's topic is the
 * one its owner chose (kept where its module is), else what its name says. No storage, no model: words only.
 */
const TOPIC = new Set<string>(INTERESTS.map((i) => i.id));
export const isTopic = (x: unknown): x is InterestId => typeof x === "string" && TOPIC.has(x);

/** Words that show an interest on a profile but say too little alone in a search: "civil engineer" isn't software. */
const LOOSE = new Set(["engineer", "content", "brand", "process", "admin", "reporting", "analysis", "analyst", "risk", "audit", "react", "campaign", "operations", "accounts"]);
const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, " ").trim()} `;

/** The topics some words are about, in Skill Up's order; none when they name none. */
export function topicsIn(text: string): InterestId[] {
  const t = plain(text);
  return INTERESTS.filter((i) => t.includes(plain(i.label)) || i.words.some((w) => !LOOSE.has(w) && t.includes(plain(w)))).map((i) => i.id);
}

/** What to type in Find for a topic. */
export const topicSearch = (t: InterestId) => INTERESTS.find((i) => i.id === t)?.words[0] ?? interestLabel(t);

export interface About {
  name: string;
  about: string;
  /** The module or the Skill Up topic its owner chose, or "". */
  module?: string | null;
}

/** A community's topics: the one chosen, else those its name says, else those its description says. */
export function communityTopics(c: About): InterestId[] {
  if (isTopic(c.module)) return [c.module];
  const named = topicsIn(c.name);
  return named.length ? named : topicsIn(c.about);
}

export interface Looking {
  /** The words searched for. */
  q?: string;
  /** Topics already known (a course's). */
  topics?: readonly string[];
  /** The module looked in; Jobs' own communities count for any job search. */
  module?: string;
}

const SKIP = new Set(["and", "the", "for", "with", "job", "jobs", "senior", "junior", "lead", "manager", "remote"]);

/** How well a community fits what someone is looking at: 0 when nothing ties them, so it isn't shown. */
export function communityFit(c: About, l: Looking): number {
  const words = plain(l.q ?? "").trim().split(" ").filter((w) => w.length > 1 && !SKIP.has(w));
  const text = plain(`${c.name} ${c.about}`);
  const said = words.length > 0 && words.every((w) => text.includes(` ${w} `));
  const want = [...(l.topics ?? []), ...topicsIn(l.q ?? "")];
  const at = communityTopics(c).some((t) => want.includes(t));
  const here = !!l.module && c.module === l.module;
  return (said ? 4 : 0) + (at ? 3 : 0) + (here ? 1 : 0);
}

/** A community that fits, as a line on a course or in Find. Never who is in it. */
export interface RelatedCommunity {
  id: string;
  name: string;
  photo?: string;
  members: number;
  /** The viewer is in it. */
  joined: boolean;
}
export interface RelatedDiscussion {
  id: string;
  communityId: string;
  community: string;
  title: string;
  replies: number;
  lastActivityAt: string;
}
export interface Related {
  /** Whether the viewer has a network profile: without one, communities stay closed. */
  onNetwork: boolean;
  communities: RelatedCommunity[];
  /** Discussions about the course asked about, or one of its lessons, in communities the viewer may read. */
  discussions: RelatedDiscussion[];
  /** The community a new discussion starts in: the viewer's best fitting one, else any they're in. */
  postIn?: string;
}
