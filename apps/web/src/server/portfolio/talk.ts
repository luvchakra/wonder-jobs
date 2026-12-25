/**
 * Likes and comments on a portfolio (owner, 2026-12-25: "able to share it, should be able to like it, should be able to
 * comment on it"). Everything starts from `open`, so only someone who may open the page sees or adds anything, and a
 * page that is off, taken down, its owner's suspended or blocked is not there at all.
 *   - Reading needs no account; liking and commenting do, each on the member's own press through `network.post`.
 *   - A comment shows the name it was posted as, to everyone who can open the page. The writer or the page's owner can
 *     remove it; the owner can turn likes and comments off (in the published page).
 *   - Blocked and suspended people's are left out; a reported one goes for its reporter at once and for everyone at
 *     three, until an admin decides (server/memberReports.ts).
 */
import type { PortfolioContent } from "@/domain/portfolio/portfolio";
import { newId } from "@/lib/ids";
import type { Session } from "../auth";
import { HiringError } from "../hiring";
import { memberDecisions } from "../moderation";
import { fileReport, hiddenFrom, reports } from "../modules/safety";
import { audit, gate, NETWORK, now, tell } from "../network/network";
import { dayAgo, reportedAway } from "../network/social";
import { suspendedIds } from "../suspensions";
import { likes, none, open, PORTFOLIO, ready, remarks, type PortfolioRow, type RemarkRow } from "./portfolio";

export const REMARK_ID = /^pc_[A-Za-z0-9_-]{6,40}$/;
const A_DAY = 50;
const SHOWN = 200;
export const MAX_REMARK = 1000;

export interface Remark {
  id: string;
  name: string;
  body: string;
  at: string;
  mine: boolean;
  canDelete: boolean;
}
export interface Talk {
  likes: number;
  liked: boolean;
  comments: Remark[];
}
const QUIET: Talk = { likes: 0, liked: false, comments: [] };
export const talkOn = (c: Pick<PortfolioContent, "talk">) => c.talk !== false;

async function page(slug: string, viewer: Session | null): Promise<PortfolioRow> {
  const o = await open(slug, viewer);
  if (!o || "closed" in o) throw none();
  if (!talkOn(o.content)) throw new HiringError("Likes and comments are off on this page.", 409);
  return o.row;
}

async function read(row: PortfolioRow, viewer: Session | null): Promise<Talk> {
  const me = viewer?.tenantId ?? "";
  const [liked, said, gone, hidden] = await Promise.all([
    likes().find({ portfolio_id: row.id }, { limit: 5000 }),
    remarks().find({ portfolio_id: row.id }, { order: "created_at", desc: true, limit: SHOWN }),
    suspendedIds(me || null),
    me ? hiddenFrom(NETWORK, me) : new Set<string>(),
  ]);
  const seen = said.filter((c) => c.tenant_id === me || (!gone.has(c.tenant_id) && !hidden.has(c.tenant_id)));
  const flagged = seen.length ? await reports().findIn("subject_id", seen.map((c) => c.id), { module: PORTFOLIO, subject_kind: "message" }) : [];
  const by = new Map<string, Set<string>>();
  for (const r of flagged) by.set(r.subject_id, (by.get(r.subject_id) ?? new Set()).add(r.reporter_tenant));
  const decided = await memberDecisions();
  // `reportedAway` reads Network's own decisions; a portfolio comment's are kept under its own name.
  const away = (c: RemarkRow) => {
    const shown = decided[`${PORTFOLIO}:message:${c.id}`]?.shown;
    if (c.tenant_id === me) return false;
    if (by.get(c.id)?.has(me)) return true;
    return shown === undefined ? reportedAway(c.id, by.get(c.id), me, {}) : !shown;
  };
  const counted = liked.filter((l) => l.tenant_id === me || !gone.has(l.tenant_id));
  return {
    likes: counted.length,
    liked: !!me && counted.some((l) => l.tenant_id === me),
    comments: seen.filter((c) => !away(c)).reverse().map((c) => ({ id: c.id, name: c.name, body: c.body, at: c.created_at, mine: c.tenant_id === me, canDelete: !!me && (c.tenant_id === me || row.tenant_id === me) })),
  };
}

/** What a visitor sees under the page. Never stops the page itself from opening. */
export async function talkFor(slug: string, viewer: Session | null): Promise<Talk> {
  try {
    return await read(await page(slug, viewer), viewer);
  } catch (e) {
    if (!(e instanceof HiringError)) console.error("[portfolio talk]", e instanceof Error ? e.message : e);
    return QUIET;
  }
}

export async function like(s: Session, slug: string, on: boolean, confirmed: boolean): Promise<Talk> {
  return ready(async () => {
    const row = await page(slug, s);
    if (on) {
      await gate(s.tenantId, "network.post", confirmed, "Liking");
      await likes().upsert({ portfolio_id: row.id, tenant_id: s.tenantId, created_at: now() }, ["portfolio_id", "tenant_id"]);
    } else await likes().remove({ portfolio_id: row.id, tenant_id: s.tenantId });
    return read(row, s);
  });
}

export async function comment(s: Session, slug: string, body: string, postedAs: string, confirmed: boolean): Promise<Talk> {
  return ready(async () => {
    const row = await page(slug, s);
    const text = body.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_REMARK);
    if (!text) throw new HiringError("Write a comment first.", 400);
    const name = await nameOf(s);
    if (!name) throw new HiringError("Add your name to your Career Profile first, so people know who is writing.", 409);
    // The name on screen when they pressed Post is the one that goes out.
    if (name !== postedAs) throw new HiringError(`Your name is now ${name}. Press Post again to use it.`, 409);
    const recent = await remarks().find({ tenant_id: s.tenantId }, { order: "created_at", desc: true, limit: A_DAY });
    if (recent.filter((c) => c.created_at > dayAgo()).length >= A_DAY) throw new HiringError("You've commented a lot today. Try again tomorrow.", 429);
    await gate(s.tenantId, "network.post", confirmed, "Commenting");
    const c: RemarkRow = { id: newId("pc"), portfolio_id: row.id, tenant_id: s.tenantId, name, body: text, created_at: now() };
    await remarks().insert(c);
    await audit(s.tenantId, "network.post", c.id, "PORTFOLIO_COMMENT_POSTED");
    if (row.tenant_id !== s.tenantId) await tell(row.tenant_id, "Someone commented on your portfolio", `/p/${slug}#comments`);
    return read(row, s);
  });
}

/** The name a comment goes out under: their Career Profile's, else the account's. */
export async function nameOf(s: Session): Promise<string> {
  const { readClientState } = await import("../clientState");
  const career = await readClientState<{ dna?: { name?: string } }>(s.tenantId, "wj.career").catch(() => undefined);
  return (career?.dna?.name || s.name || "").trim().slice(0, 80);
}

/** The writer's own, or any on the owner's page (also one the page's owner has since turned comments off for). */
export async function removeComment(s: Session, slug: string, id: string): Promise<Talk> {
  return ready(async () => {
    const o = await open(slug, s);
    const c = REMARK_ID.test(id) ? await remarks().one({ id }) : undefined;
    if (!o || "closed" in o || !c || c.portfolio_id !== o.row.id || (c.tenant_id !== s.tenantId && o.row.tenant_id !== s.tenantId)) throw new HiringError("That isn't yours to remove.", 404);
    await remarks().remove({ id: c.id });
    return read(o.row, s);
  });
}

export async function reportRemark(s: Session, slug: string, id: string, reason: string): Promise<Talk> {
  return ready(async () => {
    const row = await page(slug, s);
    const c = REMARK_ID.test(id) ? await remarks().one({ id }) : undefined;
    if (!c || c.portfolio_id !== row.id || c.tenant_id === s.tenantId) throw new HiringError("That comment isn't available.", 404);
    await fileReport(PORTFOLIO, s.tenantId, { kind: "message", id: c.id, tenant: c.tenant_id }, reason);
    return read(row, s);
  });
}
