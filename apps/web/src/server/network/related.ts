/**
 * Communities beside Find and Skill Up (rules: `domain/network/topics.ts`): those that fit a search or a course, and the
 * discussions about that course. Only what the network itself would show this viewer: public communities and their own,
 * never one they're banned from, no discussion held, removed or by someone blocked, and never who anyone is.
 */
import { communityFit, type Looking, type Related } from "@/domain/network/topics";
import type { Session } from "../auth";
import { lessonsOf } from "@/domain/skills/courses";
import { coursesListedFor } from "../skillup/catalogue";
import { hiddenFrom } from "../modules/safety";
import { NETWORK, now, profiles } from "./network";
import { cmembers, communities, photoUrl, threads } from "./communities";

const SHOWN = 3;

/** The pages a discussion about a course may carry: the course's own, and each lesson's (`/s/skillup/<slug>--1-2`). None for a course this person doesn't see listed. */
async function pagesOf(s: Session, slug: string): Promise<string[]> {
  const c = (await coursesListedFor(s).catch(() => null))?.find((x) => x.slug === slug);
  return c ? [`/s/skillup/${c.slug}`, ...lessonsOf(c).map((l) => `/s/skillup/${c.slug}--${l.id.replace(".", "-")}`)] : [];
}

export async function relatedTo(s: Session, l: Looking & { course?: string }): Promise<Related> {
  const none: Related = { onNetwork: false, communities: [], discussions: [] };
  if (!(await profiles().one({ tenant_id: s.tenantId }))) return none;
  const pages = l.course ? await pagesOf(s, l.course) : [];
  const [memberships, open, talks, hidden] = await Promise.all([
    cmembers().find({ tenant_id: s.tenantId }, { limit: 500 }),
    communities().find({ visibility: "public" }, { order: "updated_at", desc: true, limit: 200 }),
    pages.length ? threads().findIn("href", pages, {}, { order: "last_activity_at", desc: true, limit: 60 }) : Promise.resolve([]),
    pages.length ? hiddenFrom(NETWORK, s.tenantId) : Promise.resolve(new Set<string>()),
  ]);
  const at = now();
  const banned = new Set(memberships.filter((m) => m.status === "banned" && !(m.banned_until && m.banned_until < at)).map((m) => m.community_id));
  const inIt = new Set(memberships.filter((m) => m.status === "member").map((m) => m.community_id));
  const known = new Map(open.map((c) => [c.id, c]));
  const missing = [...new Set([...inIt, ...talks.map((t) => t.community_id)])].filter((id) => !known.has(id));
  for (const c of missing.length ? await communities().findIn("id", missing) : []) known.set(c.id, c);
  const readable = [...known.values()].filter((c) => !banned.has(c.id) && (c.visibility === "public" || inIt.has(c.id)));
  const byId = new Map(readable.map((c) => [c.id, c]));

  const fitting = readable
    .map((c) => ({ c, fit: communityFit(c, l), joined: inIt.has(c.id) }))
    .filter((x) => x.fit > 0)
    .sort((a, b) => b.fit - a.fit || Number(b.joined) - Number(a.joined) || b.c.updated_at.localeCompare(a.c.updated_at));
  const top = fitting.slice(0, SHOWN);
  const people = top.length ? await cmembers().findIn("community_id", top.map((x) => x.c.id), { status: "member" }, { limit: 10000 }) : [];
  const postIn = fitting.find((x) => x.joined)?.c.id ?? readable.find((c) => inIt.has(c.id))?.id;
  return {
    onNetwork: true,
    communities: top.map(({ c, joined }) => ({ id: c.id, name: c.name, ...(photoUrl(c) ? { photo: photoUrl(c) } : {}), members: people.filter((p) => p.community_id === c.id).length, joined })),
    discussions: talks
      .filter((t) => byId.has(t.community_id) && !hidden.has(t.tenant_id) && (t.state ?? "live") === "live")
      .slice(0, SHOWN)
      .map((t) => ({ id: t.id, communityId: t.community_id, community: byId.get(t.community_id)!.name, title: t.title, replies: t.reply_count, lastActivityAt: t.last_activity_at })),
    ...(postIn ? { postIn } : {}),
  };
}
