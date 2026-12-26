/**
 * Portfolio pages (owner, 2026-12-23): a member's own page at /p/<slug>, built from their Career Profile, Skill Up and
 * the network, with their choices on top (domain/portfolio).
 *
 * Reading someone's published page is a cross-tenant read by design, and `viewPortfolio` is the only door to it:
 *   - only a published copy is ever read, and it holds nothing the member hid;
 *   - the page opens only to the people it's for (anyone, network members, connections), and each section only to its own;
 *   - people who blocked each other don't get each other's page while signed in;
 *   - a page moderation took down opens for nobody but its owner.
 * Publishing goes through `resolveCapability` ("network.portfolio"), needs the member's own confirmed press, and is
 * refused when the page to be published isn't the one on their screen. Account ids never leave the server.
 */
import { buildPortfolio, careerSources, cleanDraft, defaultDraft, IMAGE_ID, interestSources, LEVEL, MAX_IMAGES, maySee, MODULE_INTERESTS, portfolioHash, SLUG, slugProblem, visibleTo, type ModuleUse, type OpenTo, type PortfolioContent, type PortfolioDraft, type PortfolioSources, type SourceItem, type ViewerLevel } from "@/domain/portfolio/portfolio";
import { EMPTY_DNA, type CareerDNA } from "@/domain/career/types";
import { mayOpen } from "@/domain/network/network";
import { interestLabel, type CoursePrefs } from "@/domain/skills/courseCatalogue";
import { courseMinutes, courseProgress, lessonsOf, thumbnailOf } from "@/domain/skills/courses";
import { newId } from "@/lib/ids";
import type { Session } from "../auth";
import { readClientState } from "../clientState";
import { table } from "../db/table";
import { HiringError } from "../hiring";
import { hiddenListingIds } from "../moderation";
import { cleanPhoto } from "../modules/photo";
import { blockedBetween, hiddenFrom } from "../modules/safety";
import { cmembers, communities } from "../network/communities";
import { listings } from "../modules/responses";
import { audit, conns, gate, NETWORK, now, profiles, updates } from "../network/network";
import { EVERYONE } from "../network/social";
import { decryptFile, encryptFile } from "../resume/files";
import { coursesOpenToAll } from "../skillup/catalogue";
import { certificatesOf } from "../skillup/study";
import { stateStore, type StateStoreName } from "../state";
import { touchTenant } from "../supabase";
import { suspensionOf } from "../suspensions";

/** Its name in the reports and in Admin → Moderation. */
export const PORTFOLIO = "portfolio";

export type PortfolioRow = {
  tenant_id: string;
  id: string;
  slug: string | null;
  draft: unknown;
  published: PortfolioContent | null;
  published_hash: string | null;
  open_to: OpenTo;
  indexable: boolean;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  /** How often the member had it written today (migration 0070). */
  written_on?: string | null;
  written_count?: number;
};
type MediaRow = { id: string; tenant_id: string; mime: string; ciphertext: string; created_at: string };
export type LikeRow = { portfolio_id: string; tenant_id: string; created_at: string };
export type RemarkRow = { id: string; portfolio_id: string; tenant_id: string; name: string; body: string; created_at: string };
export const likes = () => table<LikeRow>("portfolio_likes");
export const remarks = () => table<RemarkRow>("portfolio_comments");
export const portfolios = () => table<PortfolioRow>("portfolios");
export const pictures = () => table<MediaRow>("portfolio_media");
const mediaKey = (tenant: string) => `portfolio-media:${tenant}`;

const noTables = (e: unknown) => /portfolio.*(schema cache|does not exist)|(schema cache|does not exist).*portfolio/i.test(e instanceof Error ? e.message : "");
/** Before migration 0065 the tables aren't there: say so, rather than "Something went wrong". */
export async function ready<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (!(e instanceof HiringError) && noTables(e)) throw new HiringError("Portfolios aren't switched on yet. Try again later.", 409);
    throw e;
  }
}

/* ---- what the page can be made from ------------------------------------------------------------------------------ */

type CareerDoc = { dna?: CareerDNA; courseLessonsWatched?: string[]; learningPath?: string[]; coursePrefs?: CoursePrefs };

async function moduleUse(tenant: string): Promise<Record<string, ModuleUse>> {
  // Only the modules that may suggest an interest are read at all (never Therapists or Buy & Sell).
  const read = await Promise.all(
    Object.keys(MODULE_INTERESTS).map(async (id) => {
      const s = await readClientState<{ saved?: object; responses?: object; recentSearches?: string[] }>(tenant, `wj.m.${id}` as StateStoreName).catch(() => undefined);
      return [id, { saved: Object.keys(s?.saved ?? {}).length, responses: Object.keys(s?.responses ?? {}).length, searches: (s?.recentSearches ?? []).filter((x) => typeof x === "string") }] as const;
    }),
  );
  return Object.fromEntries(read);
}

async function publicCommunities(tenant: string): Promise<SourceItem[]> {
  const mine = await cmembers().find({ tenant_id: tenant, status: "member" }, { limit: 100 });
  const rows = mine.length ? await communities().findIn("id", mine.map((m) => m.community_id), { visibility: "public" }) : [];
  return rows.sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ key: `com:${c.id}`, title: c.name, ...(c.about ? { text: c.about.slice(0, 160) } : {}), url: `/c/${encodeURIComponent(c.id)}`, auto: true }));
}

/** What the member offers on WonderWorks and anyone can open already: their own open listings. Never Therapists or Buy & Sell. */
const OFFERED: Record<string, string> = { services: "Service", teaching: "Teaching", events: "Event" };
async function openOffers(tenant: string): Promise<SourceItem[]> {
  const rows = await listings().find({ created_by: tenant, status: "open" }, { order: "updated_at", desc: true, limit: 50 });
  return rows
    .filter((l) => Object.hasOwn(OFFERED, l.module))
    .slice(0, 12)
    .map((l) => ({ key: `ls:${l.id}`, title: l.title, sub: [OFFERED[l.module], l.location].filter(Boolean).join(", "), ...(l.description ? { text: opening(l.description) } : {}), url: `/s/${l.module}/ws_${l.id}`, linkLabel: "See details", auto: true }));
}

/** The start of a longer text, ending at a word. */
const opening = (s: string, n = 240) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, "")}…`;
};

/** Their latest posts addressed to everyone on the network; one for connections only is never offered. */
async function openPosts(tenant: string): Promise<SourceItem[]> {
  const rows = await updates().find({ tenant_id: tenant, kind: EVERYONE }, { order: "created_at", desc: true, limit: 30 });
  return rows
    .filter((u) => u.text.trim().length >= 40 && !u.reshare_of)
    .slice(0, 12)
    .map((u, i) => ({ key: `post:${u.id}`, title: opening(u.text, 280), when: day(u.created_at), auto: i < 3 }));
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** Courses finished on Skill Up (only those open to every member, so a page never names a closed one), and certificates. */
async function finishedCourses(tenant: string, watched: readonly string[]): Promise<{ items: SourceItem[]; learning: string[] }> {
  const [open, certs] = await Promise.all([coursesOpenToAll().catch(() => null), certificatesOf(tenant).catch(() => [])]);
  const cert = new Map(certs.map((c) => [c.slug, c]));
  const done = (open ?? []).filter((c) => !courseProgress(c, watched).next);
  const proof = (slug: string) => {
    const c = cert.get(slug);
    return c ? { url: `/certificate/${c.code}`, linkLabel: "Certificate", verified: true as const, when: day(c.at) } : {};
  };
  const items: SourceItem[] = done.map((c) => ({ key: `course:${c.slug}`, title: c.title, sub: "WonderWorks Skill Up", text: `${lessonsOf(c).length} lessons, ${courseMinutes(c)} minutes`, tags: c.skills.slice(0, 5), ...(!c.plainCover && !c.charged && thumbnailOf(c.slug) ? { image: thumbnailOf(c.slug)! } : {}), ...proof(c.slug), auto: true }));
  // A certificate stands even if its course has since closed.
  for (const c of certs) if (!done.some((d) => d.slug === c.slug)) items.push({ key: `course:${c.slug}`, title: c.course, sub: "WonderWorks Skill Up", ...proof(c.slug), auto: true });
  // Started and not finished: offered, and off until the member wants it said.
  for (const c of open ?? []) {
    const p = courseProgress(c, watched);
    if (p.next && watched.some((k) => k.startsWith(`${c.slug}/`))) items.push({ key: `course:${c.slug}`, title: c.title, sub: "Learning now on WonderWorks Skill Up", tags: c.skills.slice(0, 5), auto: false, why: "You're part way through" });
  }
  return { items, learning: [...new Set(done.flatMap((c) => c.interests.slice(0, 1)).map(interestLabel))] };
}

export async function sourcesFor(tenant: string): Promise<PortfolioSources> {
  const [career, modules, coms, avatar, net, offers, posts] = await Promise.all([
    readClientState<CareerDoc>(tenant, "wj.career"),
    moduleUse(tenant),
    publicCommunities(tenant).catch(() => []),
    stateStore.get(tenant, "wj.avatar").catch(() => undefined),
    profiles().one({ tenant_id: tenant }).catch(() => undefined),
    openOffers(tenant).catch(() => []),
    openPosts(tenant).catch(() => []),
  ]);
  const dna: CareerDNA = { ...EMPTY_DNA, ...(career?.dna ?? {}) };
  const { industries, items, ...head } = careerSources(dna);
  const courses = await finishedCourses(tenant, career?.courseLessonsWatched ?? []);
  const learning = [...(career?.coursePrefs?.interests ?? []).map(interestLabel), ...courses.learning];
  return {
    ...head,
    hasPhoto: !!(avatar?.state as { data?: string } | undefined)?.data,
    onNetwork: !!net,
    items: { ...items, courses: courses.items, listings: offers, posts, communities: coms, interests: interestSources({ industries, research: dna.history?.researchInterests ?? [], learning, modules }) },
  };
}

/* ---- the member's own ---------------------------------------------------------------------------------------------- */

export interface PortfolioStatus {
  id: string;
  /** The live address; null while nothing is published. */
  slug: string | null;
  publishedAt: string | null;
  hash: string | null;
  openTo: OpenTo;
  /** Taken down by WonderWorks after reports. */
  takenDown: boolean;
}
export interface MyPortfolio {
  draft: PortfolioDraft;
  sources: PortfolioSources;
  status: PortfolioStatus | null;
}

const statusOf = async (r: PortfolioRow | undefined): Promise<PortfolioStatus | null> => (r ? { id: r.id, slug: r.published ? r.slug : null, publishedAt: r.published ? r.published_at : null, hash: r.published ? r.published_hash : null, openTo: r.open_to, takenDown: (await hiddenListingIds(PORTFOLIO)).has(r.id) } : null);

export async function myPortfolio(s: Session): Promise<MyPortfolio> {
  const [row, sources] = await ready(() => Promise.all([portfolios().one({ tenant_id: s.tenantId }), sourcesFor(s.tenantId)]));
  return { draft: await draftOf(s.tenantId, row, sources), sources, status: await statusOf(row) };
}

/** Their choices, cleaned. With no address yet (a draft can be saved before the Career Profile has a name), the name gives one. */
export async function draftOf(tenant: string, row: PortfolioRow | undefined, sources: PortfolioSources): Promise<PortfolioDraft> {
  const base = defaultDraft(sources);
  const draft = cleanDraft(row?.draft, base);
  return row?.draft && draft.slug ? draft : { ...draft, slug: await freeSlug(tenant, base.slug) };
}

const takenBy = async (tenant: string, slug: string) => {
  const r = await portfolios().one({ slug });
  return !!r && r.tenant_id !== tenant;
};
/** The name as an address, with a number when someone has it already; empty when the name gives none. */
async function freeSlug(tenant: string, wanted: string): Promise<string> {
  if (slugProblem(wanted)) return "";
  for (let n = 1; n <= 20; n++) {
    const slug = n === 1 ? wanted : `${wanted.slice(0, 37)}-${n}`;
    if (SLUG.test(slug) && !(await takenBy(tenant, slug))) return slug;
  }
  return "";
}

/** Keep the member's choices. Nothing here changes the page anyone else sees. */
export async function saveDraft(s: Session, raw: unknown): Promise<{ draft: PortfolioDraft; slugProblem: string }> {
  return ready(async () => {
    const old = await portfolios().one({ tenant_id: s.tenantId });
    const draft = cleanDraft(raw, defaultDraft({ name: "", headline: "", items: {} }));
    const at = now();
    if (old) await portfolios().update({ tenant_id: s.tenantId }, { draft, updated_at: at });
    else {
      await touchTenant(s.tenantId);
      await portfolios().upsert({ tenant_id: s.tenantId, id: newId("pf"), slug: null, draft, published: null, published_hash: null, open_to: "public", indexable: false, published_at: null, created_at: at, updated_at: at }, ["tenant_id"]);
    }
    return { draft, slugProblem: slugProblem(draft.slug) || ((await takenBy(s.tenantId, draft.slug)) ? "Someone already has that address. Try another." : "") };
  });
}

/** Put the page live, exactly as the member just previewed it: `hash` is the preview's own. */
export async function publishPortfolio(s: Session, hash: string, confirmed?: boolean): Promise<PortfolioStatus> {
  return ready(async () => {
    const row = await portfolios().one({ tenant_id: s.tenantId });
    if (!row) throw new HiringError("Set up your portfolio first.", 409);
    const sources = await sourcesFor(s.tenantId);
    const draft = await draftOf(s.tenantId, row, sources);
    const content = buildPortfolio(draft, sources);
    if (!content.name) throw new HiringError("Add your name to your Career Profile first.", 400);
    if (!content.sections.length) throw new HiringError("There's nothing on the page yet. Add something, or show a section.", 400);
    const problem = slugProblem(draft.slug);
    if (problem) throw new HiringError(problem, 400);
    if (portfolioHash(content, draft) !== hash) throw new HiringError("Something changed since this page was drawn. Look at it again, then publish.", 409);
    await gate(s.tenantId, "network.portfolio", confirmed, "Publishing your portfolio");
    // Pressed twice, or nothing new: the page is already this one.
    if (row.published && row.published_hash === hash && row.slug === draft.slug) return (await statusOf(row))!;
    if (await takenBy(s.tenantId, draft.slug)) throw new HiringError("Someone already has that address. Try another.", 409);
    const at = now();
    const next = { slug: draft.slug, published: content, published_hash: hash, open_to: draft.openTo, indexable: draft.indexable && draft.openTo === "public", published_at: at, updated_at: at };
    try {
      await portfolios().update({ tenant_id: s.tenantId }, next);
    } catch (e) {
      // Two people pressed Publish on one address at once: the database lets one have it.
      if (/duplicate|unique/i.test(e instanceof Error ? e.message : "")) throw new HiringError("Someone already has that address. Try another.", 409);
      throw e;
    }
    await audit(s.tenantId, "network.portfolio", `${row.id}:${hash}`, "PORTFOLIO_PUBLISHED");
    return (await statusOf({ ...row, ...next }))!;
  });
}

/** Take the page down at once; the choices stay, so it can be published again. */
export async function unpublishPortfolio(s: Session): Promise<void> {
  await ready(async () => {
    const row = await portfolios().one({ tenant_id: s.tenantId });
    if (!row?.published) return;
    await portfolios().update({ tenant_id: s.tenantId }, { slug: null, published: null, published_hash: null, published_at: null, indexable: false, updated_at: now() });
    await audit(s.tenantId, "network.portfolio", `${row.id}:unpublished:${now()}`, "PORTFOLIO_UNPUBLISHED");
  });
}

/* ---- pictures ------------------------------------------------------------------------------------------------------ */

const imagesIn = (v: unknown): Set<string> => new Set(JSON.stringify(v ?? "").match(/pm_[A-Za-z0-9_-]{6,40}/g) ?? []);

/** Keep a picture for the member's work. Ones neither the draft nor the live page uses go after a day. */
export async function addPicture(s: Session, bytes: Buffer, claimed?: string): Promise<{ id: string }> {
  return ready(async () => {
    const [row, all] = await Promise.all([portfolios().one({ tenant_id: s.tenantId }), pictures().find({ tenant_id: s.tenantId }, { order: "created_at", desc: true, limit: 100 })]);
    const used = new Set([...imagesIn(row?.draft), ...imagesIn(row?.published)]);
    const old = new Date(Date.now() - 864e5).toISOString();
    const stale = all.filter((m) => !used.has(m.id) && m.created_at < old);
    for (const m of stale) await pictures().remove({ id: m.id, tenant_id: s.tenantId });
    if (all.length - stale.length >= MAX_IMAGES) throw new HiringError(`You can keep up to ${MAX_IMAGES} pictures. Remove some, or try again tomorrow.`, 409);
    const c = cleanPhoto(bytes, claimed);
    if ("problem" in c) throw new HiringError(c.problem);
    await touchTenant(s.tenantId);
    const id = newId("pm");
    await pictures().insert({ id, tenant_id: s.tenantId, mime: c.mime, ciphertext: encryptFile(mediaKey(s.tenantId), id, c.bytes), created_at: now() });
    return { id };
  });
}

export const none = () => new HiringError("Not found", 404);
async function picture(tenant: string, id: string): Promise<{ mime: string; bytes: Buffer }> {
  const m = IMAGE_ID.test(id) ? await pictures().one({ id, tenant_id: tenant }) : undefined;
  if (!m) throw none();
  return { mime: m.mime, bytes: decryptFile(mediaKey(tenant), id, m.ciphertext) };
}
/** The member's own picture, for the editor and its preview. */
export const myPicture = (s: Session, id: string) => picture(s.tenantId, id);

/* ---- what others see ------------------------------------------------------------------------------------------------ */

async function levelOf(owner: string, viewer: Session | null): Promise<{ level: ViewerLevel; /** Their connection to the owner. */ connectionId?: string }> {
  if (!viewer) return { level: LEVEL.public };
  if (viewer.tenantId === owner) return { level: LEVEL.self };
  const [me, a, b] = await Promise.all([profiles().one({ tenant_id: viewer.tenantId }), conns().one({ requester: viewer.tenantId, recipient: owner, status: "connected" }), conns().one({ requester: owner, recipient: viewer.tenantId, status: "connected" })]);
  if (!me) return { level: LEVEL.public };
  const c = a ?? b;
  return c ? { level: LEVEL.connection, connectionId: c.id } : { level: LEVEL.network };
}

export type PortfolioView =
  | { state: "open"; id: string; slug: string; content: PortfolioContent; level: ViewerLevel; openTo: OpenTo; indexable: boolean; /** Their network profile, when they offer Connect and it can be opened. */ networkId?: string; /** This viewer's conversation with them, on the same terms. */ messages?: string }
  /** It exists, for people this viewer isn't (yet): says so, and names no one. */
  | { state: "closed"; openTo: OpenTo }
  | { state: "none" };

/** The one door to a published page: who is asking decides what comes back, or nothing. */
export async function open(slug: string, viewer: Session | null): Promise<{ row: PortfolioRow; content: PortfolioContent; level: ViewerLevel; connectionId?: string } | { closed: OpenTo } | null> {
  const row = SLUG.test(slug) ? await portfolios().one({ slug }).catch(() => undefined) : undefined;
  if (!row?.published) return null;
  const { level, connectionId } = await levelOf(row.tenant_id, viewer);
  if (level === LEVEL.self) return { row, content: row.published, level };
  // Whether it was taken down, its owner is suspended, or the two blocked each other, must be known before anything is shown: a failure throws.
  if ((await hiddenListingIds(PORTFOLIO)).has(row.id)) return null;
  if (await suspensionOf(row.tenant_id)) return null;
  if (viewer && (await blockedBetween(NETWORK, viewer.tenantId, row.tenant_id))) return null;
  if (!maySee(row.open_to, level)) return { closed: row.open_to };
  return { row, content: visibleTo(row.published, level), level, ...(connectionId ? { connectionId } : {}) };
}

export async function viewPortfolio(slug: string, viewer: Session | null): Promise<PortfolioView> {
  const o = await open(slug, viewer);
  if (!o) return { state: "none" };
  if ("closed" in o) return { state: "closed", openTo: o.closed };
  const net = o.content.connect && o.level !== LEVEL.self ? await profiles().one({ tenant_id: o.row.tenant_id }).catch(() => undefined) : undefined;
  const networkId = net && mayOpen(net.find_by, o.level === LEVEL.connection ? "connected" : "none") ? net.public_id : undefined;
  return { state: "open", id: o.row.id, slug, content: o.content, level: o.level, openTo: o.row.open_to, indexable: o.row.indexable, ...(networkId ? { networkId, ...(o.connectionId ? { messages: `/app/network/messages/${encodeURIComponent(o.connectionId)}` } : {}) } : {}) };
}

type SeenFile = { mime: string; bytes: Buffer };

/** A picture on someone's page, only when a section this viewer sees shows it. */
export async function portfolioPicture(slug: string, id: string, viewer: Session | null): Promise<SeenFile> {
  const o = await open(slug, viewer);
  if (!o || "closed" in o || !o.content.sections.some((s) => s.items.some((i) => i.image === id))) throw none();
  return picture(o.row.tenant_id, id);
}

/** Their profile photo as it is now, only while the published page shows it. */
export async function portfolioPhoto(slug: string, viewer: Session | null): Promise<SeenFile> {
  const o = await open(slug, viewer);
  if (!o || "closed" in o || !o.content.photo) throw none();
  const p = (await stateStore.get(o.row.tenant_id, "wj.avatar").catch(() => undefined))?.state as { data?: string; type?: string } | undefined;
  if (!p?.data || !p.type) throw none();
  return { mime: p.type, bytes: Buffer.from(p.data, "base64") };
}

/** The address of a network member's portfolio, when the viewer may open it; for their network profile. */
export async function portfolioOf(viewer: Session, publicId: string): Promise<string | undefined> {
  try {
    const p = await profiles().one({ public_id: publicId });
    const row = p && (await portfolios().one({ tenant_id: p.tenant_id }));
    if (!row?.slug) return undefined;
    const o = await open(row.slug, viewer);
    return o && !("closed" in o) ? row.slug : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The same for many members at once (a community's people): public id to address, only for the pages `open` would let this
 * viewer see. The pages themselves aren't read. Any failure, migration 0065 included, gives no links rather than an error.
 */
export async function portfoliosOf(viewer: Session, publicIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    const people = await profiles().findIn("public_id", publicIds);
    const rows = (await portfolios().findIn("tenant_id", people.map((p) => p.tenant_id), {}, { columns: ["tenant_id", "id", "slug", "open_to", "published_at"] })).filter((r) => r.slug && r.published_at);
    if (!rows.length) return out;
    const [me, asked, askedBy, down, hidden] = await Promise.all([
      profiles().one({ tenant_id: viewer.tenantId }),
      conns().find({ requester: viewer.tenantId, status: "connected" }),
      conns().find({ recipient: viewer.tenantId, status: "connected" }),
      hiddenListingIds(PORTFOLIO),
      hiddenFrom(NETWORK, viewer.tenantId),
    ]);
    const connected = new Set([...asked.map((c) => c.recipient), ...askedBy.map((c) => c.requester)]);
    const idOf = new Map(people.map((p) => [p.tenant_id, p.public_id]));
    for (const r of rows) {
      const own = r.tenant_id === viewer.tenantId;
      const level = !me ? LEVEL.public : connected.has(r.tenant_id) ? LEVEL.connection : LEVEL.network;
      if (own || (!down.has(r.id) && !hidden.has(r.tenant_id) && maySee(r.open_to, level))) out.set(idOf.get(r.tenant_id)!, r.slug!);
    }
    return out;
  } catch {
    return new Map();
  }
}

/* ---- the member's data rights ---------------------------------------------------------------------------------------- */

/** Before migration 0065 nobody has one: that must not stop an account's export or deletion. Any other failure does. */
const orNothing = <T>(work: Promise<T>, nothing: T): Promise<T> =>
  work.catch((e) => {
    if (noTables(e)) return nothing;
    throw e;
  });
export async function exportPortfolio(tenantId: string): Promise<unknown> {
  const [liked, said] = await Promise.all([orNothing(likes().find({ tenant_id: tenantId }, { limit: 1000 }), []), orNothing(remarks().find({ tenant_id: tenantId }, { order: "created_at", limit: 1000 }), [])]);
  const [row, pics] = await Promise.all([orNothing(portfolios().one({ tenant_id: tenantId }), undefined), orNothing(pictures().find({ tenant_id: tenantId }, { limit: 100 }), [])]);
  return { address: row?.slug ? `/p/${row.slug}` : null, choices: row?.draft ?? null, published: row?.published ?? null, publishedAt: row?.published_at ?? null, openTo: row?.open_to ?? null, pictures: pics.map((p) => ({ id: p.id, type: p.mime, addedAt: p.created_at, download: `/api/portfolio/media/${p.id}` })), portfoliosLiked: liked.length, commentsOnPortfolios: said.map((c) => ({ postedAs: c.name, comment: c.body, at: c.created_at })) };
}
export async function erasePortfolio(tenantId: string): Promise<void> {
  await orNothing(Promise.resolve(likes().remove({ tenant_id: tenantId })).then(() => undefined), undefined);
  await orNothing(Promise.resolve(remarks().remove({ tenant_id: tenantId })).then(() => undefined), undefined);
  // What others said on this page goes with it.
  const mine = await orNothing(portfolios().one({ tenant_id: tenantId }), undefined);
  if (mine) {
    await orNothing(Promise.resolve(likes().remove({ portfolio_id: mine.id })).then(() => undefined), undefined);
    await orNothing(Promise.resolve(remarks().remove({ portfolio_id: mine.id })).then(() => undefined), undefined);
  }
  await orNothing(Promise.resolve(pictures().remove({ tenant_id: tenantId })).then(() => undefined), undefined);
  await orNothing(Promise.resolve(portfolios().remove({ tenant_id: tenantId })).then(() => undefined), undefined);
}
