import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { nearestCity } from "./places.mjs";

export const MODULES = Object.freeze(["jobs", "internships", "teaching", "services", "therapists", "cofounders", "events", "marketplace", "scholarships"]);
/**
 * Prospect datasets (WJ-815, docs/PROSPECT_DATA_API.md): organisations and public outlets served only by the
 * /v1/prospects/ routes. They are not modules: no WonderWorks module list, admin module card, /v1/search or the
 * compatibility route can read them, and a prospect route never reads a module.
 */
export const PROSPECT_DATASETS = Object.freeze(["businesses", "channels"]);
/** What a channel can be (docs/PROSPECT_DATA_API.md): a named public outlet or gathering, never a person's profile. */
export const CHANNEL_TYPES = Object.freeze(["youtube_channel", "podcast", "community", "newsletter", "forum", "publication", "event", "organisation"]);
export const PROSPECT_SCOPES = Object.freeze(["read:businesses", "read:channels", "read:signals", "lookup:enrich", "lookup:contacts"]);
const SENSITIVE = new Set(["therapists", "cofounders", "services", "marketplace"]);
/** Modules that may take public business listings from open data (OpenStreetMap…) without per-person opt-in. Marketplace: a shop's or dealer's own catalogue (never a private seller). */
const PUBLIC_BUSINESS_MODULES = new Set(["services", "therapists", "marketplace"]);
// Co-founders (owner, 2026-11-07): public posts people wrote for others to see (their public handle only, contact details removed)
// and company-level listings (a startup, never its founders). Never a person's profile.
const PUBLIC_POST_MODULES = new Set(["cofounders"]);
const PUBLIC_COMPANY_MODULES = new Set(["cofounders"]);
const VALID_KINDS = new Set(["json_api", "rss", "structured", "crawl", "upload"]);
const VALID_PERMISSION = new Set(["terms_permit", "granted_in_writing"]);
const MAX_PAGE = 100;
export const initial = () => ({ version: 1, sources: [], listings: [], consumers: [{ id: "workslake", name: "WorksLake", createdAt: new Date().toISOString() }], keys: [], usage: [], audits: [], runs: [], settings: {} });

export class ApiError extends Error {
  constructor(status, code, message, headers = {}) { super(message); this.status = status; this.code = code; this.headers = headers; }
}

export function secureEqual(a, b) {
  const x = Buffer.from(a || ""), y = Buffer.from(b || "");
  return x.length === y.length && timingSafeEqual(x, y);
}
export const digestKey = (key) => createHash("sha256").update(key).digest("hex");
export const id = (prefix) => prefix + "_" + randomBytes(12).toString("hex");
const iso = () => new Date().toISOString();

export class JsonStore {
  constructor(filename) { this.filename = filename; this.data = initial(); this.queue = Promise.resolve(); }
  async init() {
    try {
      const stored = JSON.parse(await readFile(this.filename, "utf8"));
      if (stored.version !== 1 || !Array.isArray(stored.sources) || !Array.isArray(stored.keys) || !Array.isArray(stored.listings)) throw Error("Unsupported store version");
      // Older or hand-edited files may lack the smaller tables; the rest of the service expects all of them.
      this.data = { ...initial(), ...stored, consumers: Array.isArray(stored.consumers) ? stored.consumers : initial().consumers, usage: Array.isArray(stored.usage) ? stored.usage : [], audits: Array.isArray(stored.audits) ? stored.audits : [], runs: Array.isArray(stored.runs) ? stored.runs : [] };
    } catch (e) { if (e.code !== "ENOENT") throw e; await this.persist(); }
    return this;
  }
  async persist() {
    await mkdir(dirname(this.filename), { recursive: true, mode: 0o700 });
    const tmp = this.filename + "." + process.pid + ".tmp";
    await writeFile(tmp, JSON.stringify(this.data), { mode: 0o600 });
    await rename(tmp, this.filename);
  }
  async read(fn) { await this.queue; return fn(this.data); }
  /**
   * A change that need not reach the disk at once (usage counts): applied in memory now, written within `delayMs`
   * together with whatever else changed, or on flush(). Keeps a search from rewriting the whole file.
   */
  lazy(fn, delayMs = 5000) {
    fn(this.data);
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.flush().catch(() => undefined); }, delayMs);
    this.timer.unref?.();
  }
  /** Writes everything now. */
  flush() {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    return this.change(() => undefined);
  }
  async change(fn) {
    const job = this.queue.then(async () => {
      const snapshot = structuredClone(this.data);
      const result = fn(this.data);
      try { await this.persist(); } catch (e) { this.data = snapshot; throw e; }
      return result;
    });
    this.queue = job.then(() => undefined, () => undefined);
    return job;
  }
}
export function requireAdmin(header, adminToken) {
  if (!adminToken || adminToken.length < 32 || !header?.startsWith("Bearer ") || !secureEqual(header.slice(7), adminToken)) throw new ApiError(401, "UNAUTHORIZED", "Administrator authentication required");
}
export async function requireConsumer(store, header) {
  if (!header?.startsWith("Bearer ")) throw new ApiError(401, "UNAUTHORIZED", "API key required");
  const key = header.slice(7);
  if (!/^wlg_[a-f0-9]{64}$/.test(key)) throw new ApiError(401, "UNAUTHORIZED", "Invalid API key");
  const hash = digestKey(key), now = Date.now();
  const found = await store.read((s) => s.keys.find((k) => !k.revokedAt && k.hash === hash && (!k.expiresAt || Date.parse(k.expiresAt) > now)));
  if (!found) throw new ApiError(401, "UNAUTHORIZED", "Invalid or expired API key");
  return found;
}
export function checkScope(key, module) {
  if (!MODULES.includes(module)) throw new ApiError(400, "INVALID_MODULE", "Unsupported module");
  if (!key.scopes.includes("read:" + module)) throw new ApiError(403, "FORBIDDEN", "Module not allowed for this API key");
}
export function issueKey(state, { consumerId = "workslake", scopes, expiresAt }, allowExternal = false) {
  if (consumerId !== "workslake" && !allowExternal) throw new ApiError(403, "FORBIDDEN", "External consumers are disabled");
  if (!/^[a-z][a-z0-9_-]{1,63}$/.test(consumerId)) throw new ApiError(400, "INVALID_REQUEST", "Invalid consumer ID");
  const moduleScope = (s) => MODULES.some((m) => s === "read:" + m);
  if (!Array.isArray(scopes) || !scopes.length || scopes.some((s) => !moduleScope(s) && !PROSPECT_SCOPES.includes(s))) throw new ApiError(400, "INVALID_REQUEST", "Invalid scopes");
  // A key reads WorksLake's modules or the prospect data, never both, so neither side can reach the other's rows.
  if (scopes.some(moduleScope) && scopes.some((s) => PROSPECT_SCOPES.includes(s))) throw new ApiError(400, "INVALID_REQUEST", "A key holds module scopes or prospect scopes, not both");
  if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) throw new ApiError(400, "INVALID_REQUEST", "Invalid expiration");
  if (!state.consumers.find((c) => c.id === consumerId)) state.consumers.push({ id: consumerId, name: consumerId, createdAt: iso() });
  const raw = "wlg_" + randomBytes(32).toString("hex");
  const record = { id: id("key"), consumerId, hash: digestKey(raw), prefix: raw.slice(0, 12), scopes: [...new Set(scopes)], expiresAt: expiresAt || null, createdAt: iso(), revokedAt: null };
  state.keys.push(record);
  state.audits.push({ at: iso(), action: "key.issued", target: record.id, consumerId });
  return { key: raw, record: withoutHash(record) };
}
export const withoutHash = (k) => { const { hash, ...safe } = k; return safe; };
export function revokeKey(state, keyId) {
  const k = state.keys.find((x) => x.id === keyId);
  if (!k) throw new ApiError(404, "NOT_FOUND", "Unknown API key");
  k.revokedAt = iso();
  state.audits.push({ at: iso(), action: "key.revoked", target: keyId });
  return withoutHash(k);
}
export function validateSource(source) {
  if (!source || typeof source !== "object") throw new ApiError(400, "INVALID_REQUEST", "Missing source");
  let url;
  try { url = new URL(source.url); } catch { throw new ApiError(400, "INVALID_REQUEST", "Valid HTTPS source URL required"); }
  if (url.protocol !== "https:" || url.port || url.username || url.password || !/^[a-z0-9.-]+$/i.test(url.hostname)) throw new ApiError(400, "INVALID_REQUEST", "Public HTTPS source URL required");
  if (!VALID_KINDS.has(source.kind)) throw new ApiError(400, "INVALID_REQUEST", "Invalid source method");
  // A source may also feed a prospect dataset (each binding stated in its definition), or feed only a dataset.
  const datasets = source.datasets === undefined ? [] : source.datasets;
  if (!Array.isArray(datasets) || datasets.some((d) => !PROSPECT_DATASETS.includes(d))) throw new ApiError(400, "INVALID_REQUEST", "datasets: businesses or channels");
  if (!Array.isArray(source.modules) || (!source.modules.length && !datasets.length) || source.modules.some((m) => !MODULES.includes(m))) throw new ApiError(400, "INVALID_REQUEST", "Invalid module assignment");
  // Organisations only: a businesses binding needs a source of public business or company listings, never people's profiles.
  if (datasets.includes("businesses") && source.publicBusinesses !== true && source.publicCompanies !== true) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "The businesses dataset takes only public business or company listings");
  // What a source's rows are in the channels dataset (WJ-823): an events source feeds it as "event", a forum list as "forum".
  if (source.channelType !== undefined && (!datasets.includes("channels") || !CHANNEL_TYPES.includes(source.channelType))) throw new ApiError(400, "INVALID_REQUEST", "channelType: one of " + CHANNEL_TYPES.join(", ") + ", on a source bound to channels");
  if (source.datasetMapping !== undefined) {
    const dm = source.datasetMapping;
    if (!dm || typeof dm !== "object" || Array.isArray(dm) || !datasets.length || source.kind !== "json_api" || Object.keys(dm).some((k) => !/^attr\.\w{1,40}$/.test(k))) throw new ApiError(400, "INVALID_REQUEST", "datasetMapping: attr.<field> paths, on a JSON source bound to a dataset");
    if (Object.values(dm).some((v) => !(typeof v === "string" && v.length <= 100) && !(Array.isArray(v) && v.length >= 1 && v.length <= 5 && v.every((x) => typeof x === "string" && x.length <= 100)))) throw new ApiError(400, "INVALID_REQUEST", "Mapping paths must be short strings, or a list of up to 5");
  }
  if (!VALID_PERMISSION.has(source.permission) || source.termsReviewed !== true || source.redistributionAllowed !== true || typeof source.permissionEvidence !== "string" || source.permissionEvidence.trim().length < 8) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Documented permission and display rights required");
  if ((source.kind === "structured" || source.kind === "crawl") && source.robotsReviewed !== true) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Robots review required");
  if (source.kind === "crawl") {
    if (!["sitemap", "links"].includes(source.discover)) throw new ApiError(400, "INVALID_REQUEST", "A crawl needs discover: sitemap or links");
    if (source.pathPrefix !== undefined && (typeof source.pathPrefix !== "string" || !source.pathPrefix.startsWith("/") || source.pathPrefix.length > 200)) throw new ApiError(400, "INVALID_REQUEST", "pathPrefix must be a path starting with /");
    if (source.sitemapOrder !== undefined && !["first", "newest"].includes(source.sitemapOrder)) throw new ApiError(400, "INVALID_REQUEST", "sitemapOrder must be first or newest");
    // A page sitemap that lists its newest pages last (Buddy4Study's): only its last N pages are read, newest first.
    if (source.newestPages !== undefined && (!Number.isInteger(source.newestPages) || source.newestPages < 1 || source.newestPages > 5000 || source.discover !== "sitemap")) throw new ApiError(400, "INVALID_REQUEST", "newestPages must be 1-5000, on a sitemap crawl");
    // One that lists its newest pages first (WeMakeScholars'): only its first N pages are read, in the order listed.
    if (source.firstPages !== undefined && (!Number.isInteger(source.firstPages) || source.firstPages < 1 || source.firstPages > 5000 || source.discover !== "sitemap" || source.newestPages !== undefined)) throw new ApiError(400, "INVALID_REQUEST", "firstPages must be 1-5000, on a sitemap crawl without newestPages");
    if (source.pathPattern !== undefined && (typeof source.pathPattern !== "string" || !source.pathPattern.startsWith("/") || source.pathPattern.length > 200)) throw new ApiError(400, "INVALID_REQUEST", "pathPattern must be a path pattern starting with /");
    if (source.pathExclude !== undefined && (typeof source.pathExclude !== "string" || !source.pathExclude.startsWith("/") || source.pathExclude.length > 200)) throw new ApiError(400, "pathExclude must be a path pattern starting with /");
    // A Next.js site's listing inside its page data: a dot path, read through the source's mapping (which must name a title).
    if (source.nextDataPath !== undefined && (typeof source.nextDataPath !== "string" || !/^[A-Za-z_$][\w$]*(\.[A-Za-z_$\d][\w$]*){0,9}$/.test(source.nextDataPath))) throw new ApiError(400, "INVALID_REQUEST", "nextDataPath must be a dot path like props.pageProps.item");
    if (source.nextDataPath !== undefined && typeof source.mapping?.title !== "string") throw new ApiError(400, "INVALID_REQUEST", "A nextDataPath source needs mapping.title");
    // A page read from its own title, description and labelled values (collect.mjs parsePageMeta): which labels and
    // links to read, each a short piece of the page's own wording. Not together with nextDataPath.
    if (source.pageMeta !== undefined) {
      const pm = source.pageMeta;
      const fieldsOk = (o, field) => o === undefined || (o && typeof o === "object" && !Array.isArray(o) && Object.keys(o).length <= 12 && Object.entries(o).every(([k, v]) => field.test(k) && typeof v === "string" && v.trim().length >= 1 && v.length <= 80));
      if (!pm || typeof pm !== "object" || Array.isArray(pm) || source.nextDataPath !== undefined) throw new ApiError(400, "INVALID_REQUEST", "pageMeta must be an object, on a crawl without nextDataPath");
      if (Object.keys(pm).some((k) => !["titleStrip", "titleFrom", "labels", "links"].includes(k))) throw new ApiError(400, "INVALID_REQUEST", "pageMeta takes titleStrip, titleFrom, labels and links");
      if (pm.titleFrom !== undefined && !["h1", "h2"].includes(pm.titleFrom)) throw new ApiError(400, "INVALID_REQUEST", "pageMeta.titleFrom is h1 or h2");
      if (!fieldsOk(pm.labels, /^(organization|location|description|publishedAt|attr\.\w{1,40})$/) || !fieldsOk(pm.links, /^attr\.\w{1,40}$/)) throw new ApiError(400, "INVALID_REQUEST", "pageMeta.labels and links map up to 12 fields to a short label each");
      if (pm.titleStrip !== undefined) {
        if (typeof pm.titleStrip !== "string" || !pm.titleStrip || pm.titleStrip.length > 120) throw new ApiError(400, "INVALID_REQUEST", "pageMeta.titleStrip must be a pattern of 1-120 characters");
        try { new RegExp(pm.titleStrip, "i"); } catch { throw new ApiError(400, "INVALID_REQUEST", "pageMeta.titleStrip isn't a valid pattern"); }
      }
    }
    if (source.sitemap !== undefined) {
      let sm;
      try { sm = new URL(source.sitemap); } catch { throw new ApiError(400, "INVALID_REQUEST", "sitemap must be a public HTTPS URL"); }
      if (sm.protocol !== "https:" || sm.port || sm.username || sm.password || !/^[a-z0-9.-]+$/i.test(sm.hostname)) throw new ApiError(400, "INVALID_REQUEST", "sitemap must be a public HTTPS URL");
      if (source.discover !== "sitemap") throw new ApiError(400, "INVALID_REQUEST", "A sitemap URL needs discover: sitemap");
    }
    const pages = Number(source.maxPagesPerRun ?? 20);
    if (!Number.isInteger(pages) || pages < 1 || pages > 50) throw new ApiError(400, "INVALID_REQUEST", "maxPagesPerRun must be 1-50");
    const delay = Number(source.crawlDelayMs ?? 1000);
    if (!Number.isInteger(delay) || delay < 1000 || delay > 30000) throw new ApiError(400, "INVALID_REQUEST", "crawlDelayMs must be 1000-30000");
  }
  // People modules need every person's opt-in, or (owner, 2026-11-01) public business listings from an open-data
  // source — Talent & Services and Therapists only, never people's profiles (Co-founders) or private sellers.
  const publicBusinesses = source.publicBusinesses === true && source.modules.every((m) => PUBLIC_BUSINESS_MODULES.has(m));
  if (source.publicBusinesses === true && !publicBusinesses) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Public business listings are allowed only for services, therapists and marketplace");
  const publicPosts = source.publicPosts === true && source.modules.every((m) => PUBLIC_POST_MODULES.has(m));
  if (source.publicPosts === true && !publicPosts) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Public posts are allowed only for co-founders");
  if (publicPosts && source.scrubContacts !== true) throw new ApiError(400, "INVALID_REQUEST", "A public-posts source needs scrubContacts: true, so no email address or phone number is kept");
  const publicCompanies = source.publicCompanies === true && source.modules.every((m) => PUBLIC_COMPANY_MODULES.has(m));
  if (source.publicCompanies === true && !publicCompanies) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Company listings are allowed only for co-founders");
  if (source.scrubContacts !== undefined && typeof source.scrubContacts !== "boolean") throw new ApiError(400, "INVALID_REQUEST", "scrubContacts must be true or false");
  if (source.modules.some((m) => SENSITIVE.has(m)) && source.consentVerified !== true && !publicBusinesses && !publicPosts && !publicCompanies) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Sensitive modules require verified opt-in and rights, or public business listings from open data (services, therapists, marketplace)");
  if (source.kind === "json_api" && (!source.mapping || typeof source.mapping !== "object" || typeof source.itemsPath !== "string")) throw new ApiError(400, "INVALID_REQUEST", "API requires itemsPath and mapping");
  // Delivered by a GitHub collection from the start (Overture Maps): never fetched here, so its test is its delivery.
  if (source.externalCollection !== undefined && (source.externalCollection !== true || source.kind !== "json_api")) throw new ApiError(400, "INVALID_REQUEST", "externalCollection: true, on a JSON source a GitHub collection delivers");
  // A feed paged by a number in its own address (a shop's /products.json?page=N, WJ-913): `pageParam` names it.
  if (source.pageParam !== undefined) {
    let n = NaN;
    try { const q = new URL(source.url).searchParams; if (typeof source.pageParam === "string" && q.has(source.pageParam) && q.get(source.pageParam) !== "") n = Number(q.get(source.pageParam)); } catch { /* checked below */ }
    if (source.kind !== "json_api" || source.nextPath !== undefined || source.extraUrls !== undefined || typeof source.pageParam !== "string" || !/^\w{1,30}$/.test(source.pageParam) || !Number.isInteger(n) || n < 0) throw new ApiError(400, "INVALID_REQUEST", "pageParam names a whole-number query parameter of a JSON source's URL, without nextPath or extraUrls");
  }
  if (source.kind === "json_api" && (source.nextPath !== undefined || source.pageParam !== undefined)) {
    if (source.nextPath !== undefined && (typeof source.nextPath !== "string" || !/^[\w.]{1,100}$/.test(source.nextPath))) throw new ApiError(400, "INVALID_REQUEST", "nextPath must be a dot path like links.next");
    const pages = Number(source.maxPagesPerRun ?? 5);
    if (!Number.isInteger(pages) || pages < 1 || pages > 50) throw new ApiError(400, "INVALID_REQUEST", "maxPagesPerRun must be 1-50");
  }
  if (source.geography !== undefined && (!Array.isArray(source.geography) || source.geography.length > 30 || source.geography.some((g) => typeof g !== "string" || !/^([A-Z]{2}|global|remote)$/.test(g)))) throw new ApiError(400, "INVALID_REQUEST", "geography: up to 30 two-letter country codes, global or remote");
  if (source.timezone !== undefined) {
    let ok = typeof source.timezone === "string" && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(source.timezone);
    if (ok) { try { new Intl.DateTimeFormat("en", { timeZone: source.timezone }); } catch { ok = false; } }
    if (!ok) throw new ApiError(400, "INVALID_REQUEST", "timezone must be an IANA time zone, e.g. Europe/Helsinki");
  }
  if (source.extraUrls !== undefined) {
    const jsonOk = source.kind === "json_api" && !source.nextPath;
    const linksOk = source.kind === "crawl" && source.discover === "links";
    // A structured source may read several listing pages of one site (a city's events page each, WJ-990).
    const pagesOk = source.kind === "structured";
    if (!(jsonOk || linksOk || pagesOk) || !Array.isArray(source.extraUrls) || source.extraUrls.length > 60) throw new ApiError(400, "INVALID_REQUEST", "extraUrls: up to 60, for a JSON source that isn't paged, a links crawl or a structured source");
    for (const u of source.extraUrls) {
      let x;
      try { x = new URL(u); } catch { throw new ApiError(400, "INVALID_REQUEST", "extraUrls must be URLs"); }
      if (x.protocol !== "https:" || x.hostname !== url.hostname || x.username || x.password || x.port) throw new ApiError(400, "INVALID_REQUEST", "extraUrls must be HTTPS on the source's own host");
    }
  }
  // Per-module filter (owner, 2026-11-05: Buddy4Study's internships belong in Internships, its scholarships in
  // Scholarships): each listed module keeps only the items whose field matches (or, negated, doesn't match).
  if (source.moduleFilter !== undefined) {
    const mf = source.moduleFilter;
    if (!mf || typeof mf !== "object" || Array.isArray(mf)) throw new ApiError(400, "INVALID_REQUEST", "moduleFilter must be an object keyed by module");
    for (const [m, f] of Object.entries(mf)) {
      if (!(source.modules ?? []).includes(m) && !datasets.includes(m)) throw new ApiError(400, "INVALID_REQUEST", "moduleFilter names a module the source isn't in");
      if (!f || typeof f.field !== "string" || !/^(title|organization|attr\.\w{1,40})$/.test(f.field) || (f.field.startsWith("attr.") && !source.mapping?.[f.field] && !source.pageMeta?.labels?.[f.field])) throw new ApiError(400, "INVALID_REQUEST", "moduleFilter.field must be title, organization or a mapped attr.<field>");
      if (typeof f.match !== "string" || !f.match || f.match.length > 200) throw new ApiError(400, "INVALID_REQUEST", "moduleFilter.match must be a pattern of 1-200 characters");
      try { new RegExp(f.match, "i"); } catch { throw new ApiError(400, "INVALID_REQUEST", "moduleFilter.match isn't a valid pattern"); }
      if (f.negate !== undefined && typeof f.negate !== "boolean") throw new ApiError(400, "INVALID_REQUEST", "moduleFilter.negate must be true or false");
    }
  }
  if (source.dropPastAfter !== undefined && (typeof source.dropPastAfter !== "string" || !/^\w{1,40}$/.test(source.dropPastAfter) || !(source.mapping?.["attr." + source.dropPastAfter] || source.pageMeta?.labels?.["attr." + source.dropPastAfter] || ((source.kind === "crawl" || source.kind === "structured") && ["startDate", "endDate"].includes(source.dropPastAfter))))) throw new ApiError(400, "INVALID_REQUEST", "dropPastAfter must name a mapped attr.<field>");
  if (source.mapping && Object.values(source.mapping).some((v) => !(typeof v === "string" && v.length <= 100) && !(Array.isArray(v) && v.length >= 1 && v.length <= 5 && v.every((x) => typeof x === "string" && x.length <= 100)))) throw new ApiError(400, "INVALID_REQUEST", "Mapping paths must be short strings, or a list of up to 5");
  // A feed that names the organisation in another field (owner, 2026-11-28, more sources): Dublin Core's creator (Academic
  // Jobs Online: "CNRS, LAPTh"), or part of the title or description ("University of Arkansas (Fayetteville, AR)").
  if (source.organizationFrom !== undefined) {
    const of = source.organizationFrom;
    if (source.kind !== "rss" || !of || typeof of !== "object" || !["creator", "title", "description"].includes(of.field)) throw new ApiError(400, "INVALID_REQUEST", "organizationFrom: field creator, title or description, on a feed");
    if (of.match !== undefined) {
      if (typeof of.match !== "string" || !of.match || of.match.length > 200) throw new ApiError(400, "INVALID_REQUEST", "organizationFrom.match must be a pattern of 1-200 characters");
      try { new RegExp(of.match, "i"); } catch { throw new ApiError(400, "INVALID_REQUEST", "organizationFrom.match isn't a valid pattern"); }
    }
  }
  if (source.skipUntitled !== undefined && (typeof source.skipUntitled !== "boolean" || source.kind !== "json_api")) throw new ApiError(400, "INVALID_REQUEST", "skipUntitled must be true or false, on a JSON API");
  if (source.requestDelayMs !== undefined && (!Number.isInteger(source.requestDelayMs) || source.requestDelayMs < 250 || source.requestDelayMs > 5000)) throw new ApiError(400, "INVALID_REQUEST", "requestDelayMs must be 250-5000");
  // A partner's own list needs its written permission, not just open terms; it is kept until the partner sends a new one.
  if (source.kind === "upload" && source.permission !== "granted_in_writing") throw new ApiError(403, "SOURCE_NOT_PERMITTED", "A partner upload needs the partner's written permission");
  const retentionHours = Number(source.retentionHours ?? (source.kind === "upload" ? 720 : 24));
  if (!Number.isInteger(retentionHours) || retentionHours < 1 || retentionHours > 720) throw new ApiError(400, "INVALID_REQUEST", "Retention must be 1-720 hours");
  const minIntervalMinutes = Number(source.minIntervalMinutes ?? 120);
  if (!Number.isInteger(minIntervalMinutes) || minIntervalMinutes < 15 || minIntervalMinutes > 10080) throw new ApiError(400, "INVALID_REQUEST", "Crawl interval must be 15-10080 minutes");
  return { id: id("src"), url: url.toString(), kind: source.kind, modules: [...new Set(source.modules)], ...(datasets.length ? { datasets: [...new Set(datasets)] } : {}), ...(source.datasetMapping ? { datasetMapping: { ...source.datasetMapping } } : {}), ...(source.channelType ? { channelType: source.channelType } : {}), permission: source.permission, permissionEvidence: source.permissionEvidence.trim().slice(0, 500), termsReviewed: true, robotsReviewed: source.robotsReviewed === true, redistributionAllowed: true, externalRedistributionAllowed: source.externalRedistributionAllowed === true, ...(source.skipUntitled === true ? { skipUntitled: true } : {}), consentVerified: source.consentVerified === true, ...(source.externalCollection === true ? { externalCollection: true } : {}), ...(source.publicBusinesses === true ? { publicBusinesses: true } : {}), ...(publicPosts ? { publicPosts: true } : {}), ...(publicCompanies ? { publicCompanies: true } : {}), ...(source.scrubContacts === true ? { scrubContacts: true } : {}), attribution: String(source.attribution || url.hostname).slice(0, 180), itemsPath: source.itemsPath || "", mapping: source.mapping || {}, titleCompanyPrefix: source.titleCompanyPrefix === true, allRemote: source.allRemote === true, organizationOptional: source.organizationOptional === true, ...(source.organizationFrom ? { organizationFrom: { field: source.organizationFrom.field, ...(source.organizationFrom.match ? { match: source.organizationFrom.match } : {}) } } : {}), ...(source.requestDelayMs ? { requestDelayMs: source.requestDelayMs } : {}), ...(source.extraUrls ? { extraUrls: [...new Set(source.extraUrls)] } : {}), ...(source.dropPastAfter ? { dropPastAfter: source.dropPastAfter } : {}), ...(source.moduleFilter ? { moduleFilter: Object.fromEntries(Object.entries(source.moduleFilter).map(([m, f]) => [m, { field: f.field, match: f.match, ...(f.negate ? { negate: true } : {}) }])) } : {}), ...(source.timezone ? { timezone: source.timezone } : {}), ...(source.geography?.length ? { geography: [...new Set(source.geography)] } : {}), ...(source.kind === "json_api" && (source.nextPath || source.pageParam) ? { ...(source.nextPath ? { nextPath: source.nextPath } : { pageParam: source.pageParam }), maxPagesPerRun: Number(source.maxPagesPerRun ?? 5), crawlCursor: null } : {}), ...(source.kind === "crawl" ? { discover: source.discover, pathPrefix: source.pathPrefix || "/", ...(source.pathPattern ? { pathPattern: source.pathPattern } : {}), ...(source.pathExclude ? { pathExclude: source.pathExclude } : {}), ...(source.sitemap ? { sitemap: new URL(source.sitemap).toString() } : {}), ...(source.sitemapOrder ? { sitemapOrder: source.sitemapOrder } : {}), ...(source.newestPages ? { newestPages: source.newestPages } : {}), ...(source.firstPages ? { firstPages: source.firstPages } : {}), ...(source.nextDataPath ? { nextDataPath: source.nextDataPath } : {}), ...(source.pageMeta ? { pageMeta: { ...(source.pageMeta.titleStrip ? { titleStrip: source.pageMeta.titleStrip } : {}), ...(source.pageMeta.titleFrom ? { titleFrom: source.pageMeta.titleFrom } : {}), ...(source.pageMeta.labels ? { labels: { ...source.pageMeta.labels } } : {}), ...(source.pageMeta.links ? { links: { ...source.pageMeta.links } } : {}) } } : {}), maxPagesPerRun: Number(source.maxPagesPerRun ?? 20), crawlDelayMs: Number(source.crawlDelayMs ?? 1000), crawlCursor: 0 } : {}), retentionHours, minIntervalMinutes, enabled: false, nextRunAt: null, lastSuccessAt: null, lastError: null, createdAt: iso() };
}
/** Source text as plain text: no markup (even markup that arrived escaped), no script/style bodies, single spaces. */
export function plainText(value) {
  let t = String(value ?? "");
  for (let i = 0; i < 3; i++) {
    t = t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<\/?[a-z!][^>]*>/gi, " ");
    t = t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_m, e) => {
      const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
      if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; }
      return named[e.toLowerCase()] ?? "";
    });
  }
  return t.replace(/[<>]/g, " ").replace(/\s+/g, " ").trim();
}
/**
 * A description as readable text that keeps the source's shape: paragraphs, headings and line breaks become new lines and
 * list items "- " lines (owner, 2026-11-03: descriptions showed as one run-on block). Markup is removed (even escaped
 * markup), script/style bodies dropped, spaces folded within a line, at most one blank line in a row. Plain text with no
 * markup keeps its own line breaks.
 */
export function richText(value) {
  let t = String(value ?? "");
  const BREAK = "\u0001";
  const marked = /<\/?[a-z!][^>]*>|&(amp;)*lt;\/?[a-z]/i.test(t);
  // In markup, the source's own line breaks are just spacing; in plain text they are the lines.
  if (marked) t = t.replace(/\s+/g, " ");
  for (let i = 0; i < 3; i++) {
    t = t.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
    t = t.replace(/<\s*li\b[^>]*>/gi, BREAK + "- ").replace(/<\s*(br|hr)\b[^>]*>/gi, BREAK).replace(/<\s*\/?\s*(p|div|h[1-6]|ul|ol|tr|table|section|article|header|footer|blockquote)\b[^>]*>/gi, BREAK);
    t = t.replace(/<\/?[a-z!][^>]*>/gi, " ");
    t = t.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_m, e) => {
      const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
      if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; }
      return named[e.toLowerCase()] ?? "";
    });
  }
  t = t.replace(/[<>]/g, " ").split(BREAK).join("\n");
  return t
    .split("\n")
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^- *$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
/**
 * A source's extra fields (mapping keys `attr.<name>`, e.g. `attr.startDate` for an event), kept as they are stated:
 * text cut to 300 characters, numbers and true/false as they are. Nothing is derived or guessed.
 */
function attributesOf(source, value, raw) {
  const out = {};
  // A page's structured data (an Event's dates and state, read by parseStructured): the same names, the same limits.
  if (source.kind !== "json_api") {
    const given = raw && typeof raw.attributes === "object" && !Array.isArray(raw.attributes) ? raw.attributes : {};
    for (const [key, v] of Object.entries(given).slice(0, 20)) {
      if (!/^[A-Za-z][\w]{0,40}$/.test(key) || !["string", "number", "boolean"].includes(typeof v)) continue;
      out[key] = typeof v === "string" ? plainText(v).slice(0, 300) : v;
    }
    return out;
  }
  if (!source.mapping) return out;
  for (const [key, path] of Object.entries(source.mapping)) {
    if (!key.startsWith("attr.")) continue;
    const v = value(path);
    if (v === undefined) continue;
    out[key.slice(5)] = typeof v === "string" ? plainText(v).slice(0, 300) : v;
  }
  return out;
}
/** The source's stated time zone, when it gives times without one (Helsinki's UTC moments): kept beside the record's own fields. */
const withZone = (source, attrs) => (source.timezone && attrs.timezone === undefined ? { ...attrs, timezone: source.timezone } : attrs);
const regionNames = (() => { try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; } })();
/** "GB" → "United Kingdom"; anything that isn't a two-letter code is returned as it is. */
export function countryName(v) {
  if (!/^[A-Z]{2}$/.test(v) || !regionNames) return v;
  try { const n = regionNames.of(v); return n && n !== v ? n : v; } catch { return v; }
}
/**
 * Text with the ways to reach a person taken out: email addresses (also written "name [at] host dot com"), phone numbers,
 * and handles of messaging apps ("telegram: @x", "whatsapp +91..."). For sources of people's public posts, where the post
 * may carry the author's own contact details; those are never kept (owner, 2026-11-07).
 */
export function scrubContacts(text) {
  return String(text ?? "")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, " ")
    .replace(/[\w.+-]+\s*[[(]\s*at\s*[\])]\s*[\w-]+(?:\s*(?:\.|[[(]\s*dot\s*[\])])\s*[\w-]+)+/gi, " ")
    .replace(/(?:whats\s?app|telegram|signal|skype|discord|wechat|dm me|call me|text me)[^\n.]{0,40}/gi, " ")
    .replace(/\+?\d[\d ().-]{7,}\d/g, (m) => (m.replace(/\D/g, "").length < 9 || /^\d{4}-\d{2}-\d{2}/.test(m) || /^\d{4}\s?[-–]\s?\d{4}$/.test(m) ? m : " "))
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}
/** A remote-only source's events are online (WJ-990: CodeChef's contests), unless a record states otherwise. */
function onlineOnly(source, attributes) {
  if (source.allRemote !== true || !source.modules.includes("events") || attributes?.online !== undefined) return attributes;
  return { ...(attributes ?? {}), online: true };
}
export function normalize(source, raw, module, observedAt = iso()) {
  // An unmapped field is absent, never the whole record; and only text, numbers and booleans count as values.
  const one = (path) => {
    // A template ("https://www.openstreetmap.org/{type}/{id}") is filled from the record's paths; any missing one leaves
    // the field unset, so no half-made link is ever stored.
    // A literal ("=Amazon"): the same text for every record, for a source that is one company's own board.
    if (typeof path === "string" && path.startsWith("=")) return path.slice(1).trim() || undefined;
    if (typeof path === "string" && path.includes("{")) {
      let missing = false;
      const filled = path.replace(/\{([\w.]{1,80})\}/g, (_, p) => {
        const v = one(p);
        if (v === undefined || v === "") missing = true;
        return encodeURIComponent(String(v ?? ""));
      });
      return missing ? undefined : filled;
    }
    const parts = String(path || "").split(".").filter(Boolean);
    if (!parts.length) return undefined;
    // A part "addresses[address_purpose=LOCATION]" picks the array's first element whose field has that value (WJ-915).
    const step = (acc, part) => {
      if (!acc || typeof acc !== "object") return undefined;
      const pick = /^([\w-]{1,80})\[([\w-]{1,80})=([^\]]{1,80})\]$/.exec(part);
      if (!pick) return acc[part];
      const list = acc[pick[1]];
      return Array.isArray(list) ? list.find((el) => el && typeof el === "object" && String(el[pick[2]] ?? "") === pick[3]) : undefined;
    };
    const found = parts.reduce(step, raw);
    return ["string", "number", "boolean"].includes(typeof found) ? found : undefined;
  };
  // A mapping may list several paths (town, region, country): their values, as given, joined in order, empty ones and
  // repeats left out. Only the last path is read as a country: a two-letter code there is shown as the country's name,
  // while one earlier is a region's own code and stays as it is (a US state "CA" is California, not Canada; WJ-912).
  const value = (path) => {
    if (!Array.isArray(path)) return one(path);
    const seen = new Set();
    const last = path.length - 1;
    const parts = path.map((p, i) => [i, one(p)]).filter(([, v]) => v !== undefined && String(v).trim()).map(([i, v]) => (i === last ? countryName(String(v).trim()) : String(v).trim())).filter((v) => !seen.has(v.toLowerCase()) && seen.add(v.toLowerCase()));
    return parts.length ? parts.join(", ") : undefined;
  };
  const field = (name) => source.kind === "json_api" ? value(source.mapping[name]) : raw && ["string", "number", "boolean"].includes(typeof raw[name]) ? raw[name] : undefined;
  const scrub = (t) => (source.scrubContacts === true ? scrubContacts(t) : t);
  let title = scrub(plainText(field("title"))).slice(0, 240);
  // A feed of companies (publicCompanies) names who posted each entry as its <author>: a person, never kept as the organisation.
  let organization = source.kind === "rss" && source.publicCompanies === true ? "" : scrub(plainText(field("organization") ?? field("employer"))).slice(0, 200);
  // A feed whose organisation is in another field says which (and, with a pattern, which part: its first group).
  if (source.organizationFrom && source.kind === "rss") {
    const text = plainText(raw?.[source.organizationFrom.field]);
    const m = source.organizationFrom.match ? new RegExp(source.organizationFrom.match, "i").exec(text) : null;
    organization = scrub(String(source.organizationFrom.match ? m?.[1] ?? "" : text).trim()).slice(0, 200);
  }
  // A feed that names the company only as "Company: Title" says so in its own format; the source opts in to reading it.
  if (!organization && source.titleCompanyPrefix) {
    const at = title.indexOf(": ");
    if (at > 0 && at < 80 && title.length > at + 2) { organization = title.slice(0, at).trim(); title = title.slice(at + 2).trim(); }
  }
  const canonicalUrl = String(field("canonicalUrl") ?? field("applyUrl") ?? field("url") ?? "").trim();
  let parsed;
  try { parsed = new URL(canonicalUrl); } catch { return null; }
  if (!title || (!organization && !source.organizationOptional) || parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
  const originalId = String(field("id") ?? canonicalUrl);
  const publishedRaw = field("publishedAt") ?? field("postedAt");
  // A source may give the date as Unix time, in seconds or milliseconds (Himalayas' pubDate): read as that moment.
  const epoch = /^\d{10}(\d{3})?$/.test(String(publishedRaw ?? "")) ? Number(publishedRaw) * (String(publishedRaw).length === 10 ? 1000 : 1) : null;
  const publishedAt = epoch ? new Date(epoch).toISOString() : publishedRaw && Number.isFinite(Date.parse(String(publishedRaw))) ? new Date(String(publishedRaw)).toISOString() : null;
  const unique = createHash("sha256").update(module + "|" + source.id + "|" + originalId).digest("hex").slice(0, 24);
  // The organiser's own website, for its logo: the one the source names (a school's site), else, for a listing that is
  // its own organiser (an event), its own page's site. Never a job board's or the gateway's.
  const orgUrl = String(field("organizationUrl") ?? "").trim();
  const domainOf = (u) => { try { const h = new URL(/^https?:\/\//i.test(u) ? u : "https://" + u).hostname.toLowerCase().replace(/^www\./, ""); return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) ? h : ""; } catch { return ""; } };
  const organizationDomain = domainOf(orgUrl) || (source.organizationOptional ? domainOf(parsed.toString()) : "");
  return { id: module + "_" + unique, module, sourceId: source.id, sourceName: source.attribution, sourceMethod: source.kind, title, organization, location: plainText(field("location")).slice(0, 180), description: scrub(richText(field("description"))).slice(0, 12000), canonicalUrl: parsed.toString(), publishedAt, observedAt, expiresAt: new Date(Date.parse(observedAt) + source.retentionHours * 3600000).toISOString(), remote: source.allRemote === true || field("remote") === true || field("remote") === "true", externalRedistributionAllowed: source.externalRedistributionAllowed, attributes: withZone(source, onlineOnly(source, attributesOf(source, value, raw))), ...(organizationDomain ? { organizationDomain } : {}), status: "active" };
}
function signCursor(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return body + "." + createHmac("sha256", secret).update(body).digest("base64url");
}
function readCursor(cursor, secret) {
  if (!cursor) return null;
  const parts = cursor.split(".");
  if (parts.length !== 2 || !secureEqual(parts[1], createHmac("sha256", secret).update(parts[0]).digest("base64url"))) throw new ApiError(400, "INVALID_CURSOR", "Invalid cursor");
  try { return JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")); } catch { throw new ApiError(400, "INVALID_CURSOR", "Invalid cursor"); }
}
/** What a search may see and how it pages: the module (scope-checked), words, places, page and the sources it may read. */
export function searchPlan(state, consumer, payload, secret) {
  const module = payload?.module;
  checkScope(consumer, module);
  const limit = Math.min(MAX_PAGE, Math.max(1, Number.isInteger(payload.limit) ? payload.limit : 50));
  const query = String(payload.query ?? "").trim().toLowerCase().slice(0, 200);
  const locations = Array.isArray(payload.locations) ? payload.locations.filter((x) => typeof x === "string").slice(0, 10).map((x) => x.toLowerCase()) : [];
  const fingerprint = createHash("sha256").update(JSON.stringify({ module, query, locations })).digest("hex");
  const cursor = readCursor(payload.cursor, secret);
  if (cursor && (cursor.f !== fingerprint || !Number.isInteger(cursor.offset) || cursor.offset < 0 || cursor.offset > 100000)) throw new ApiError(400, "INVALID_CURSOR", "Cursor does not match search");
  const sourceIds = state.sources.filter((s) => s.enabled && s.modules.includes(module) && s.redistributionAllowed).filter((s) => consumer.consumerId === "workslake" || s.externalRedistributionAllowed).map((s) => s.id);
  return { module, query, locations, limit, offset: cursor?.offset ?? 0, fingerprint, sourceIds };
}
/** One page of a search from the rows that matched (`matched` in all). */
export function searchResponse(plan, rows, matched, secret) {
  const next = plan.offset + plan.limit < matched ? signCursor({ f: plan.fingerprint, offset: plan.offset + plan.limit }, secret) : null;
  return { requestId: id("req"), module: plan.module, results: rows, nextCursor: next, metadata: { totalReturned: rows.length, matched, sourceCount: plan.sourceIds.length, cacheStatus: "indexed", asOf: iso() } };
}
/** The words of a query, each matched on its own (lower-case, at most 8, punctuation dropped). */
export function queryWords(query) {
  return String(query ?? "").toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean).slice(0, 8);
}
/** Every word of the query appears somewhere in the text (an empty query matches everything). */
export function matchesWords(text, query) {
  const t = String(text ?? "").toLowerCase();
  return queryWords(query).every((w) => t.includes(w));
}
/** What a listing is searched by: its words, and for a prospect dataset row its tokens (category and contact marks). */
export const listingText = (x) => x.title + " " + x.description + " " + x.organization + " " + (x.attributes?.breadcrumb ?? "") + (x.tokens ? " " + x.tokens : "");
/** A prospect search's token filters: every `all` token present, and one token of each `anyOf` group. Other searches have neither. */
export function matchesTokens(text, plan) {
  const t = String(text ?? "").toLowerCase();
  return (plan.all ?? []).every((k) => t.includes(k)) && (plan.anyOf ?? []).every((group) => !group.length || group.some((k) => t.includes(k)));
}
/** The search as an in-memory filter (a file store; tests). A database store runs the same filter in SQL. */
export function filterListings(listings, plan, now = Date.now()) {
  const allowed = new Set(plan.sourceIds);
  const all = listings.filter((x) => x.module === plan.module && allowed.has(x.sourceId) && x.status === "active" && Date.parse(x.expiresAt) > now && matchesWords(listingText(x), plan.query) && matchesTokens(listingText(x), plan) && (!plan.locations.length || plan.locations.some((l) => x.location.toLowerCase().includes(l)))).sort((a, b) => (b.publishedAt || b.observedAt).localeCompare(a.publishedAt || a.observedAt) || a.id.localeCompare(b.id));
  return { rows: all.slice(plan.offset, plan.offset + plan.limit), matched: all.length };
}
export function search(state, consumer, payload, secret) {
  const plan = searchPlan(state, consumer, payload, secret);
  const { rows, matched } = filterListings(state.listings, plan);
  return searchResponse(plan, rows, matched, secret);
}
/**
 * Listings kept in the state document itself (the standalone service's file store). A database store gives its own
 * `listings` with the same four calls, so the listings never sit in one big document there.
 */
export function stateListings(store) {
  return {
    async search(plan) { return store.read((s) => filterListings(s.listings, plan)); },
    async get(id) { return store.read((s) => s.listings.find((x) => x.id === id)); },
    async replace(sourceId, results, merge) {
      const fresh = new Set(results.map((x) => x.id));
      // As the database store does: a run that replaces removes what is older than the run, so the earlier batches of
      // one bulk run (delivered with merge, the same observedAt) stay when its last batch replaces (WJ-817).
      const runAt = results.reduce((m, l) => (l.observedAt < m ? l.observedAt : m), new Date().toISOString());
      return store.change((s) => {
        s.listings = s.listings.filter((x) => x.sourceId !== sourceId || (!fresh.has(x.id) && (merge || x.observedAt >= runAt))).concat(results).filter((x) => Date.parse(x.expiresAt) > Date.now());
        return s.listings.filter((x) => x.sourceId === sourceId).length;
      });
    },
    async counts() {
      return store.read((s) => {
        const now = Date.now();
        const bySource = {}, byModule = {};
        for (const l of s.listings) if (Date.parse(l.expiresAt) > now) { bySource[l.sourceId] = (bySource[l.sourceId] ?? 0) + 1; byModule[l.module] = (byModule[l.module] ?? 0) + 1; }
        return { bySource, byModule };
      });
    },
  };
}
export function recordUsage(state, consumer, route, module, results = 0, extra = undefined) {
  const day = iso().slice(0, 10);
  // A prospect route also records whose request it was (an opaque tenant id) and the paid units spent: counts only.
  const tenant = extra?.tenant ?? undefined;
  let item = state.usage.find((u) => u.day === day && u.consumerId === consumer.consumerId && u.keyId === consumer.id && u.route === route && u.module === module && u.tenant === tenant);
  if (!item) state.usage.push(item = { day, consumerId: consumer.consumerId, keyId: consumer.id, route, module, ...(tenant ? { tenant, units: 0 } : {}), count: 0, results: 0 });
  item.count++; item.results += results;
  if (tenant) item.units = (item.units ?? 0) + (extra?.units ?? 0);
  state.usage = state.usage.filter((u) => Date.parse(u.day) > Date.now() - 93 * 86400000);
}

/**
 * A fixed one-minute allowance per API key, in memory (one instance; a shared limiter replaces it with several).
 * `take` returns 0 when the call is allowed, else the seconds until the allowance renews.
 */
export class RateLimiter {
  constructor(perMinute = 120, now = () => Date.now()) { this.perMinute = perMinute; this.now = now; this.windows = new Map(); }
  take(keyId) {
    const t = this.now(), w = this.windows.get(keyId);
    if (!w || t - w.start >= 60000) {
      if (this.windows.size > 5000) for (const [k, v] of this.windows) if (t - v.start >= 60000) this.windows.delete(k);
      this.windows.set(keyId, { start: t, count: 1 });
      return 0;
    }
    if (w.count >= this.perMinute) return Math.max(1, Math.ceil((w.start + 60000 - t) / 1000));
    w.count++;
    return 0;
  }
}

/** Keeps the run log to its newest entries. */
export const MAX_RUNS = 300;
export function logRun(state, run) {
  if (!Array.isArray(state.runs)) state.runs = [];
  state.runs.push(run);
  if (state.runs.length > MAX_RUNS) state.runs.splice(0, state.runs.length - MAX_RUNS);
}

/**
 * Every raw record of a run, normalised for each of the source's modules: one record seen twice counts once (`repeats`),
 * and one whose `dropPastAfter` date has gone by (an event that is over) is left out (`past`). Neither counts against
 * the source's quality; `discovered` is what was left to judge.
 */
export function normalizeAll(source, items, observedAt, now = Date.now()) {
  const out = [], seen = new Set();
  let repeats = 0, past = 0, filtered = 0;
  const today = new Date(now); today.setUTCHours(0, 0, 0, 0);
  const one = (from, item, module) => {
    const n = normalize(from, item, module, observedAt);
    // A feed that also lists records with no name in the language read (Helsinki's Finnish-only events) opts in to leaving
    // them out: complete but for their title, they say nothing about the source's quality.
    if (!n && source.skipUntitled && normalize({ ...from, mapping: { ...from.mapping, title: "=untitled" } }, item, module, observedAt)) { filtered++; return; }
    if (n && !keepForModule(source, module, n)) { filtered++; return; }
    if (n && source.dropPastAfter) {
      const when = Date.parse(String(n.attributes?.[source.dropPastAfter] ?? ""));
      if (Number.isFinite(when) && when < today.getTime()) { past++; return; }
    }
    if (n && seen.has(n.id)) repeats++;
    else if (n) {
      seen.add(n.id);
      // A channels row says what kind of outlet it is, from its source's definition; a module's row is untouched.
      if (module === "channels" && source.channelType) n.attributes = { ...n.attributes, channelType: source.channelType };
      out.push(PROSPECT_DATASETS.includes(module) ? datasetRow(n) : n);
    }
  };
  for (const module of source.modules) for (const item of items) one(source, item, module);
  // What the source's own modules gave is what its quality is judged by, exactly as before it fed a dataset.
  const judged = source.modules.length ? { valid: out.length, repeats, past, filtered, discovered: items.length * source.modules.length - repeats - past - filtered } : null;
  // A dataset binding reads the same records again with the dataset's extra fields, as rows of the dataset.
  const datasets = source.datasets ?? [];
  const forDataset = datasets.length && source.datasetMapping ? { ...source, mapping: { ...source.mapping, ...source.datasetMapping } } : source;
  for (const dataset of datasets) for (const item of items) one(forDataset, item, dataset);
  if (judged) return { results: out, ...judged, ...(datasets.length ? { datasetRows: out.length - judged.valid } : {}) };
  return { results: out, valid: out.length, repeats, past, filtered, discovered: items.length * datasets.length - repeats - past - filtered };
}

/** A source's per-module filter (validateSource): whether this listing belongs in this module. No filter keeps it. */
export function keepForModule(source, module, n) {
  const f = source.moduleFilter?.[module];
  if (!f) return true;
  const value = f.field === "title" ? n.title : f.field === "organization" ? n.organization : n.attributes?.[f.field.slice(5)];
  const hit = new RegExp(f.match, "i").test(String(value ?? ""));
  return f.negate ? !hit : hit;
}

/** Keeps the audit trail to its newest entries, so the state document stays small. */
export const MAX_AUDITS = 1000;
export function pushAudit(state, entry) {
  state.audits.push(entry);
  if (state.audits.length > MAX_AUDITS) state.audits.splice(0, state.audits.length - MAX_AUDITS);
}

const CATEGORY_ALIASES = Object.freeze({
  plumbing: "plumber", plumbers: "plumber", electricians: "electrician", electrical: "electrician", hvacservice: "hvac", airconditioning: "hvac", acrepair: "hvac", acservice: "hvac",
  painting: "painter", painters: "painter", carpentry: "carpenter", carpenters: "carpenter", roofing: "roofer", tiling: "tiler",
  appliancerepairservice: "appliancerepair", pestcontrolservice: "pestcontrol", homecleaning: "cleaning", cleaningservice: "cleaning", janitorialservice: "cleaning",
  electronicsrepairshop: "electronicsrepair", solarinstallation: "solar", itserviceandcomputerrepair: "itservices", computerrepair: "itservices", mobilephonerepair: "mobilerepair",
  interiordesign: "interiordesigner", keyandlocksmith: "locksmith", waterpurificationservice: "waterpurifier", homesecurity: "securitysystems", elevatorservice: "elevator",
  fitnesscommunity: "fitnesscommunity", retailwholesale: "retailwholesale",
});
/**
 * A category as a tag: lower case, letters and digits only ("electronics_repair" and "Electronics repair" are one), and
 * one tag for the names sources use for the same trade ("plumbing" and "plumber"; WJ-817).
 */
export const categoryTag = (v) => { const t = String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, ""); return CATEGORY_ALIASES[t] ?? t; };
/** A listing's stated categories (OpenStreetMap's craft, a source's own category), as tags. */
export function categoriesOf(listing) {
  const a = listing.attributes ?? {};
  const raw = [a.craft, a.category, a.shop, a.office, a.amenity].filter((v) => typeof v === "string").flatMap((v) => v.split(/[;,|]/));
  return [...new Set(raw.map(categoryTag).filter((t) => t.length >= 2 && t.length <= 40))].slice(0, 8);
}
/** A website a source states, as an https/http URL; "" when it isn't one. */
export function websiteOf(listing) {
  const a = listing.attributes ?? {};
  for (const v of [a.website, a.contactWebsite]) {
    if (typeof v !== "string" || !v.trim()) continue;
    try {
      const u = new URL(/^https?:\/\//i.test(v.trim()) ? v.trim() : "https://" + v.trim());
      if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) && !u.username && !u.password) return u.toString();
    } catch { /* not a URL: left out */ }
  }
  return "";
}
/** A website's host as a search token ("domq<host, letters and digits>q"), so a row is found by its organisation's domain. */
export function domainToken(urlOrDomain) {
  let host = String(urlOrDomain ?? "").trim().toLowerCase();
  try { host = new URL(/^https?:\/\//.test(host) ? host : "https://" + host).hostname; } catch { return ""; }
  const key = host.replace(/^www\./, "").replace(/[^a-z0-9]/g, "");
  return key.length >= 4 && key.length <= 60 ? "domq" + key + "q" : "";
}
/**
 * A prospect dataset's row: the listing as normalised, plus the nearest listed city when its address names none (the
 * map point decides, as the app does for Talent & Services; marked `cityDerived`), and the tokens a prospect search
 * filters by: `catq<tag>q` per category, `hasqwebsiteq`, `hasqphoneq`, `hasqemailq`, `domq<host>q`. Nothing else is derived.
 */
export function datasetRow(n) {
  const a = { ...(n.attributes ?? {}) };
  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined);
  const lat = num(a.lat) ?? num(a.clat), lon = num(a.lon) ?? num(a.clon);
  let location = n.location;
  if (!(typeof a.city === "string" && a.city.trim())) {
    const near = lat !== undefined && lon !== undefined ? nearestCity(lat, lon) : undefined;
    if (near) {
      a.city = near.name; a.cityDerived = true;
      if (!location.toLowerCase().includes(near.name.toLowerCase())) location = [location, near.name].filter(Boolean).join(", ").slice(0, 180);
    }
  }
  const site = websiteOf({ attributes: a });
  const tokens = [...categoriesOf({ attributes: a }).map((t) => "catq" + t + "q"), typeof a.channelType === "string" && CHANNEL_TYPES.includes(a.channelType) ? "catq" + categoryTag(a.channelType) + "q" : "", site ? "hasqwebsiteq" : "", site ? domainToken(site) : "", [a.phone, a.contactPhone].some((v) => typeof v === "string" && v.replace(/\D/g, "").length >= 7) ? "hasqphoneq" : "", [a.email, a.contactEmail].some((v) => typeof v === "string" && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim())) ? "hasqemailq" : ""].filter(Boolean).join(" ");
  return { ...n, location, attributes: a, ...(tokens ? { tokens } : {}) };
}

/**
 * The parts of a reviewed definition that a registered source takes when its file changes (WJ-815): whether outside
 * consumers may see it, its dataset bindings, the dataset's extra fields and the permission evidence. Everything else a
 * registered source keeps as it was added. Returns the fields that changed; the source is checked again as a whole.
 */
export const RECONCILED_FIELDS = Object.freeze(["externalRedistributionAllowed", "datasets", "datasetMapping", "channelType", "permissionEvidence", "publicPosts", "publicCompanies", "scrubContacts", "skipUntitled"]);
export function reconcileSource(stored, definition) {
  const next = { ...stored };
  for (const f of RECONCILED_FIELDS) { if (definition[f] === undefined) delete next[f]; else next[f] = definition[f]; }
  const checked = validateSource(next);
  const changed = RECONCILED_FIELDS.filter((f) => JSON.stringify(checked[f] ?? null) !== JSON.stringify(stored[f] ?? null));
  for (const f of changed) { if (checked[f] === undefined) delete stored[f]; else stored[f] = checked[f]; }
  return changed;
}
