import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { ApiError, normalizeAll } from "./core.mjs";
import { crawlRecords } from "./crawl.mjs";

function publicAddress(ip) {
  if (isIP(ip) === 4) {
    const p = ip.split(".").map(Number);
    const [a, b, c] = p;
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 ||
      a === 192 && (b === 168 || b === 0 && c === 0) ||
      a === 100 && b >= 64 && b <= 127 || a === 198 && (b === 18 || b === 19) ||
      a === 192 && b === 0 && (c === 0 || c === 2) ||
      a === 198 && b === 51 && c === 100 || a === 203 && b === 0 && c === 113
    );
  }
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.includes(".") || v.startsWith("::ffff:") || v.startsWith("64:ff9b:")) return false;
    return !(v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("2001:db8") || v.startsWith("2001:0:") || v.startsWith("2002:"));
  }
  return false;
}
/**
 * A `lookup` that always answers with the address already checked, so the connection cannot be sent elsewhere by a
 * second DNS answer. Node's HTTPS client asks with `all: true` and needs a list back; older callers want one address.
 */
export function pinnedLookup(selected) {
  return (_host, options, callback) => (options?.all ? callback(null, [{ address: selected.address, family: selected.family }]) : callback(null, selected.address, selected.family));
}
export function checkPublicUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw new ApiError(400, "UNSAFE_URL", "Invalid destination"); }
  if (url.protocol !== "https:" || url.port || url.username || url.password || isIP(url.hostname) || !url.hostname.includes(".") || url.hostname.endsWith(".local") || url.hostname.endsWith(".internal")) throw new ApiError(400, "UNSAFE_URL", "Only public HTTPS hostnames are permitted");
  return url;
}
/**
 * How long to wait for a URL: 12 s, or what an Overpass-style query asks the server to spend on it (its "[timeout:N]")
 * plus 5 s, capped at 35 s. A query cut off early keeps its server slot busy, so the next ones are refused (429).
 */
export function requestTimeoutMs(input) {
  let q = "";
  try { q = decodeURIComponent(new URL(input).search); } catch { return 12000; }
  const m = /\[timeout:(\d{1,3})\]/.exec(q);
  return m ? Math.min(35000, Math.max(12000, (Number(m[1]) + 5) * 1000)) : 12000;
}
/** What a page crawl asks for: the page as a browser gets it. (A site that negotiates content, like Hasgeek, answers a request that prefers JSON with a JSON version of the page that has no JSON-LD.) */
export const PAGE_ACCEPT = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5";
// Ends with */* (Teaching, 2026-11-05): edjoin.org answers 406 to a request whose Accept has no */*, so its robots.txt "didn't load".
const FEED_ACCEPT = "application/json, application/rss+xml, application/ld+json, text/xml, text/html;q=0.8, */*;q=0.1";

/**
 * Reads a response body up to `maxBytes`. Past it: refused (TOO_LARGE), or, with `partial`, cut at the limit and the
 * connection closed (exported for tests).
 */
export function readBody(res, { maxBytes, partial = false, abort }) {
  return new Promise((resolve, reject) => {
    const chunks = []; let bytes = 0, done = false;
    const finish = () => { if (!done) { done = true; resolve(Buffer.concat(chunks).toString("utf8")); } };
    res.on("data", (chunk) => {
      if (done) return;
      if (bytes + chunk.length > maxBytes) {
        if (!partial) { done = true; const e = new ApiError(413, "TOO_LARGE", "Source response exceeds size limit"); abort(e); reject(e); return; }
        chunks.push(chunk.subarray(0, maxBytes - bytes));
        bytes = maxBytes;
        finish();
        abort();
        return;
      }
      bytes += chunk.length;
      chunks.push(chunk);
    });
    res.on("end", finish);
    res.on("error", (e) => { if (!done) { done = true; reject(e); } });
  });
}

/**
 * `partial` (feeds only): a response bigger than `maxBytes` is cut at the limit instead of refused. A feed lists its
 * newest items first and is read item by item, so its first 2 MB are its newest listings; the item the cut lands in is
 * incomplete and parseFeed leaves it out (owner, 2026-11-05: We Work Remotely's feed "too large" — fix it by design,
 * not per source). JSON and pages can't be read in part, so they are still refused.
 */
export async function safeGet(input, { origin = null, maxBytes = 2_000_000, redirects = 2, accept = FEED_ACCEPT, partial = false } = {}) {
  const url = checkPublicUrl(input);
  if (origin && url.hostname !== origin) throw new ApiError(403, "UNSAFE_REDIRECT", "Cross-host redirects are not allowed");
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((a) => !publicAddress(a.address))) throw new ApiError(403, "UNSAFE_DESTINATION", "Destination address is blocked");
  const selected = addresses[0];
  const response = await new Promise((resolve, reject) => {
    const req = request(url, {
      method: "GET",
      timeout: requestTimeoutMs(input),
      headers: { "user-agent": "WorksLakeGateway/1.0 (authorized public-source collection)", accept, "accept-encoding": "gzip, deflate, br" },
      lookup: pinnedLookup(selected),
    }, (res) => {
      // Compressed transfer (2026-11-07, crawl speed): HTML, feeds and sitemaps are 5-10x smaller over the wire. The size
      // limit applies to the decoded text, so a small compressed body can never expand past it.
      const body = decoded(res, url);
      readBody(body, { maxBytes, partial: partial && res.statusCode === 200, abort: (e) => req.destroy(e) }).then((text) => resolve({ status: res.statusCode, headers: res.headers, text }), reject);
    });
    req.on("timeout", () => req.destroy(new ApiError(504, "SOURCE_TIMEOUT", "Source timed out")));
    req.on("error", reject);
    req.end();
  });
  if ([301, 302, 303, 307, 308].includes(response.status)) {
    if (!redirects || !response.headers.location) throw new ApiError(502, "UNSAFE_REDIRECT", "Too many redirects");
    return safeGet(new URL(response.headers.location, url).toString(), { origin: origin || url.hostname, maxBytes, redirects: redirects - 1, accept, partial });
  }
  if (response.status !== 200) {
    // The source's own status and Retry-After travel with the error, so a crawl can slow down on 429/503 (crawl.mjs).
    const e = new ApiError(502, "SOURCE_UNAVAILABLE", "Source responded " + response.status);
    e.upstream = response.status;
    e.retryAfterMs = retryAfterMs(response.headers["retry-after"]);
    throw e;
  }
  return response.text;
}

/** A response's body as text bytes: decompressed when the source sent it gzip, deflate or brotli, or as a .gz sitemap file. */
export function decoded(res, url) {
  const enc = String(res.headers["content-encoding"] || "").trim().toLowerCase();
  const fail = (z) => { z.on("error", (e) => z.destroyed || z.destroy(e)); res.on("error", (e) => z.destroy(e)); return res.pipe(z); };
  if (enc === "gzip" || enc === "x-gzip" || (!enc && /\.gz$/i.test(url.pathname))) return fail(createGunzip());
  if (enc === "br") return fail(createBrotliDecompress());
  if (enc === "deflate") return fail(createInflate());
  return res;
}

/** Retry-After in ms: seconds or an HTTP date; null when absent or unreadable. Capped at 10 minutes. */
export function retryAfterMs(value, now = Date.now()) {
  if (value === undefined || value === null || value === "") return null;
  const v = String(value).trim();
  const ms = /^\d+$/.test(v) ? Number(v) * 1000 : Date.parse(v) - now;
  return Number.isFinite(ms) ? Math.min(600_000, Math.max(0, ms)) : null;
}

/**
 * robots.txt as the gateway reads it: the group for our agent (else `*`), its Allow/Disallow rules, and its
 * Crawl-delay in seconds (null when it sets none).
 */
export function parseRobots(robots, agent = "WorksLakeGateway") {
  const groups = [];
  let agents = [], rules = [], delay = null, hasRules = false;
  const flush = () => { if (agents.length) groups.push({ agents, rules, delay }); agents = []; rules = []; delay = null; hasRules = false; };
  for (const line of robots.split(/\r?\n/)) {
    const clean = line.split("#")[0].trim();
    const split = clean.indexOf(":");
    if (split < 0) continue;
    const name = clean.slice(0, split).trim().toLowerCase();
    const value = clean.slice(split + 1).trim();
    if (name === "user-agent") { if (hasRules) flush(); agents.push(value.toLowerCase()); }
    else if ((name === "allow" || name === "disallow") && agents.length) { rules.push({ type: name, path: value }); hasRules = true; }
    else if (name === "crawl-delay" && agents.length) { const n = Number(value); if (Number.isFinite(n) && n >= 0) delay = n; hasRules = true; }
  }
  flush();
  const exact = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const selected = exact.length ? exact : groups.filter((g) => g.agents.includes("*"));
  const delays = selected.map((g) => g.delay).filter((d) => d !== null);
  // Sitemap lines belong to no group: the site's own list of where its sitemaps are, on any host.
  const sitemaps = [...robots.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1].trim()).slice(0, 50);
  return { rules: selected.flatMap((g) => g.rules), crawlDelay: delays.length ? Math.max(...delays) : null, sitemaps };
}
/** Whether robots.txt lets our agent fetch `path` (path plus query). */
export function robotsAllowed(robots, path, agent = "WorksLakeGateway") {
  return allowedBy(parseRobots(robots, agent).rules, path);
}
/** The most specific (longest) matching rule decides; Allow beats Disallow when they are equally specific. */
export function allowedBy(rules, path) {
  let best = null;
  for (const rule of rules) {
    if (!rule.path || !robotsPattern(rule.path).test(path)) continue;
    if (!best || rule.path.length > best.path.length || rule.path.length === best.path.length && rule.type === "allow") best = rule;
  }
  return !best || best.type === "allow";
}
/** A robots.txt path rule as a matcher: `*` is any run of characters and a trailing `$` anchors the end. */
export function robotsPattern(rule) {
  const anchored = rule.endsWith("$");
  const body = (anchored ? rule.slice(0, -1) : rule).split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}
export async function checkRobots(source) {
  const base = new URL(source.url);
  let txt;
  try { txt = await safeGet(base.origin + "/robots.txt", { origin: base.hostname, maxBytes: 128000, redirects: 0 }); }
  catch (e) {
    // Robots missing (404) is permitted; any other uncertainty fails closed.
    if (e.code === "SOURCE_UNAVAILABLE" && e.message.endsWith("404")) return { rules: [], crawlDelay: null, sitemaps: [] };
    // Say what the site answered, so an admin can tell a site that refuses our server (403) from one that's down.
    const status = /responded (\d{3})/.exec(e.message || "")?.[1];
    throw new ApiError(403, "ROBOTS_UNAVAILABLE", `Cannot verify robots policy (robots.txt ${status ? `responded ${status}` : e.code === "SOURCE_TIMEOUT" ? "timed out" : "didn't load"})`);
  }
  if (!robotsAllowed(txt, base.pathname + base.search)) throw new ApiError(403, "ROBOTS_DENIED", "Robots policy disallows this path");
  return parseRobots(txt);
}
export function decodeEntities(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|[lr]squo|[lr]dquo|ndash|mdash|hellip);/gi, (_m, entity) => {
    // The typographic ones too: sites write quotes and dashes as named entities (Hub71's "&rsquo;", WJ-914).
    const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201c", rdquo: "\u201d", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026" };
    if (entity.startsWith("#")) {
      const n = entity[1]?.toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return named[entity.toLowerCase()] || "";
  });
}
const strip = (s) => decodeEntities(String(s || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
/** A field's inner text as the feed gave it (CDATA unwrapped), markup kept: a description's shape is read by core's richText. */
const rawTag = (s, key) => { const m = s.match(new RegExp("<(?:[\\w]+:)?" + key + "\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w]+:)?" + key + ">", "i")); return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1").trim() : ""; };
const tag = (s, key) => { const m = s.match(new RegExp("<(?:[\\w]+:)?" + key + "\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w]+:)?" + key + ">", "i")); return m ? strip(m[1]) : ""; };
export function parseFeed(xml) {
  return [...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi)].slice(0, 500).map(([block]) => {
    // An Atom link is an attribute, so its "&" arrives as "&amp;".
    const href = block.match(/<link\b[^>]*\bhref=["']([^"']+)["']/i)?.[1];
    const atom = href ? decodeEntities(href) : href;
    return { id: tag(block, "guid") || tag(block, "id") || tag(block, "link") || atom, title: tag(block, "title"), organization: tag(block, "company") || tag(block, "organization") || tag(block, "author"), location: tag(block, "location") || tag(block, "city") || tag(block, "region"), canonicalUrl: tag(block, "link") || atom || tag(block, "url"), description: rawTag(block, "description") || rawTag(block, "summary") || rawTag(block, "content"), publishedAt: tag(block, "pubDate") || tag(block, "published") || tag(block, "updated") || tag(block, "date"), creator: tag(block, "creator") };
  });
}
/**
 * An Event's own dates and state, as its page states them (schema.org): startDate and endDate as given, online when its
 * attendance mode is online or mixed, cancelled or postponed when its status says so. A field it doesn't state is left out.
 */
export function eventAttributes(o) {
  const out = {};
  const day = (v) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v.trim().slice(0, 40) : undefined);
  const start = day(o.startDate), end = day(o.endDate);
  if (start) out.startDate = start;
  if (end) out.endDate = end;
  const mode = String(o.eventAttendanceMode ?? "");
  if (/Online|Mixed/i.test(mode)) out.online = true;
  else if (/Offline/i.test(mode)) out.online = false;
  const status = String(o.eventStatus ?? "");
  if (/Cancelled/i.test(status)) out.cancelled = true;
  if (/Postponed/i.test(status)) out.postponed = true;
  return out;
}
/**
 * schema.org's LocalBusiness and the trade types under it that a services directory uses (a law firm's LegalService, a
 * salon's BeautySalon, a mover's MovingCompany...): a page block of one of these is read as a business (businessRecord).
 */
export const BUSINESS_TYPES = /LocalBusiness|HomeAndConstructionBusiness|Contractor|Electrician|HVACBusiness|HousePainter|Plumber|Locksmith|RoofingContractor|ProfessionalService|LegalService|Attorney|Notary|AccountingService|FinancialService|InsuranceAgency|BeautySalon|HairSalon|NailSalon|DaySpa|HealthAndBeautyBusiness|TattooParlor|ExerciseGym|HealthClub|SportsActivityLocation|MovingCompany|AutoRepair|AutomotiveBusiness|EmploymentAgency|TravelAgency|ChildCare|DryCleaningOrLaundry|EntertainmentBusiness|RealEstateAgent|Florist/i;
/**
 * A business as its own page describes it (schema.org LocalBusiness and its trades): its name, page, description, town
 * and region, and what it says about itself — coordinates, rating, area served, services, its own website. Never its
 * telephone, email, street address, postcode, images, awards or credentials (businesses only, no contact copied).
 */
export function businessRecord(o) {
  const a = typeof o.address === "object" && o.address ? o.address : {};
  const location = [a.addressLocality, a.addressRegion].filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()).join(", ");
  const num = (v) => { const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? "")); return Number.isFinite(n) ? n : undefined; };
  const attributes = {};
  const lat = num(o.geo?.latitude), lon = num(o.geo?.longitude);
  if (lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) { attributes.lat = lat; attributes.lon = lon; }
  const rating = num(o.aggregateRating?.ratingValue), reviews = num(o.aggregateRating?.reviewCount);
  if (rating !== undefined && rating >= 0 && rating <= 5) attributes.rating = rating;
  if (reviews !== undefined && reviews >= 0) attributes.reviews = Math.round(reviews);
  const area = [o.areaServed].flat().map((x) => (typeof x === "string" ? x : x?.name)).filter((x) => typeof x === "string" && x.trim());
  if (area.length) attributes.areaServed = area.join(", ");
  const services = typeof o.hasOfferCatalog?.name === "string" ? o.hasOfferCatalog.name : undefined;
  if (services) attributes.services = services;
  const site = [o.sameAs].flat().find((x) => typeof x === "string" && /^https:\/\//i.test(x));
  if (site) {
    try { const u = new URL(site); for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k); attributes.website = u.toString(); } catch { /* not a URL */ }
  }
  return { id: o["@id"] || o.url, title: o.name, organization: o.name, location, description: String(o.description || ""), canonicalUrl: o.url || o["@id"], publishedAt: null, attributes };
}
/**
 * A Next.js page's own data (`<script id="__NEXT_DATA__">`), for sites whose listings carry no schema.org type (owner,
 * 2026-11-03, Scholarships: Buddy4Study). `path` names the listing (or a list of them) inside it, e.g.
 * "props.pageProps.scholarship"; `mapping` names each field's path inside that object (title, organization, location,
 * description, canonicalUrl, publishedAt, id, and `attr.<name>` for extra fields). Only what the page states: text,
 * numbers and true/false, a list of texts joined with ", "; nothing derived or guessed.
 */
export function parseNextData(html, path, mapping = {}) {
  const m = html.match(/<script\b[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m || !path) return [];
  let data;
  try { data = JSON.parse(m[1]); } catch { return []; }
  const at = (obj, p) => String(p || "").split(".").filter(Boolean).reduce((acc, k) => (acc && typeof acc === "object" ? acc[k] : undefined), obj);
  const scalar = (v) => {
    if (["string", "number", "boolean"].includes(typeof v)) return v;
    if (Array.isArray(v)) { const texts = v.map((x) => (["string", "number"].includes(typeof x) ? String(x) : typeof x?.name === "string" ? x.name : "")).filter(Boolean); return texts.length ? texts.slice(0, 20).join(", ") : undefined; }
    return undefined;
  };
  const found = at(data, path);
  const list = (Array.isArray(found) ? found : [found]).filter((x) => x && typeof x === "object").slice(0, 500);
  const FIELDS = ["id", "title", "organization", "location", "description", "canonicalUrl", "publishedAt"];
  return list.map((o) => {
    const rec = {};
    for (const f of FIELDS) { const v = mapping[f] ? scalar(at(o, mapping[f])) : undefined; if (v !== undefined) rec[f] = v; }
    const attributes = {};
    for (const [key, p] of Object.entries(mapping)) {
      if (!key.startsWith("attr.")) continue;
      const v = scalar(at(o, p));
      if (v !== undefined) attributes[key.slice(5)] = v;
    }
    if (Object.keys(attributes).length) rec.attributes = attributes;
    return rec;
  });
}

/** A page-reader field: one of the listing's own fields, or an extra `attr.<name>`. */
export const PAGE_META_FIELD = /^(organization|location|description|publishedAt|attr\.\w{1,40})$/;

/**
 * A page that states its listing only as a web page: no schema.org listing block, no Next.js data (a directory's
 * profile page, a scholarship's page). Read from what the page itself publishes for people and for sharing:
 *   - title: `og:title`, else `<title>`; `titleStrip` (a pattern) takes the site's own suffix off;
 *   - description: `og:description`, else the meta description;
 *   - its address: the canonical link, else `og:url`;
 *   - `labels`: a field → the label the page prints for it ("Sector", "Location"); the value is the text that follows
 *     the label on the page;
 *   - `links`: an `attr.<name>` → a link's own words ("Visit website"); the value is where that link goes (https only).
 * Only the fields a source names are read: a page's other content (people's names, contact details) is never taken.
 * One record a page, or none when it has no title. Nothing is guessed: a label the page doesn't print gives no value.
 */
export function parsePageMeta(html, cfg = {}) {
  const head = html.slice(0, 400_000);
  const meta = (name) => {
    const tag = head.match(new RegExp(`<meta\\b[^>]*\\b(?:property|name)=["']${name}["'][^>]*>`, "i"))?.[0];
    const v = tag?.match(/\bcontent=(?:"([^"]*)"|'([^']*)')/i);
    // Decoded twice: some sites escape the content attribute's text a second time ("&amp;rsquo;", WJ-914).
    return v ? decodeEntities(decodeEntities(v[1] ?? v[2] ?? "")).replace(/\s+/g, " ").trim() : "";
  };
  // A page that names its listing only in a heading (no share title, a generic <title>): `titleFrom: "h1"` reads the
  // first such heading's text first (WJ-914; i-Hub Gujarat's startup pages).
  const heading = cfg.titleFrom ? decodeEntities(html.match(new RegExp(`<${cfg.titleFrom}\\b[^>]*>([\\s\\S]*?)<\\/${cfg.titleFrom}>`, "i"))?.[1]?.replace(/<[^>]+>/g, " ") ?? "").replace(/\s+/g, " ").trim() : "";
  let title = heading || meta("og:title") || decodeEntities(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim();
  if (cfg.titleStrip) { try { title = title.replace(new RegExp(cfg.titleStrip, "i"), "").trim(); } catch { /* an unusable pattern strips nothing */ } }
  if (!title) return [];
  const rec = { title: title.slice(0, 300) };
  const description = meta("og:description") || meta("description");
  if (description) rec.description = description;
  const canonical = head.match(/<link\b[^>]*\brel=["']canonical["'][^>]*>/i)?.[0]?.match(/\bhref=["']([^"']+)["']/i)?.[1] || meta("og:url");
  if (canonical && /^https:\/\//i.test(canonical)) rec.canonicalUrl = decodeEntities(canonical);
  const attributes = {};
  const put = (field, value) => {
    if (!value || !PAGE_META_FIELD.test(field)) return;
    if (field.startsWith("attr.")) attributes[field.slice(5)] = value;
    else rec[field] = value;
  };
  const labels = Object.entries(cfg.labels ?? {});
  if (labels.length) {
    // The page's text in reading order, one piece for each run between tags; scripts, styles and comments aren't text.
    const pieces = html
      .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .split(/<[^>]+>/)
      .map((t) => decodeEntities(t).replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const norm = (t) => t.replace(/\s*:$/, "").toLowerCase();
    const known = new Set(labels.map(([, label]) => norm(String(label))));
    // A label written with its colon ("School:") matches only the page's text with the colon, so a search filter of
    // the same name earlier on the page ("School", then "All") is passed over.
    const same = (t, label) => (/:$/.test(label) ? t.replace(/\s+:$/, ":").toLowerCase() === label.toLowerCase() : norm(t) === label.toLowerCase());
    for (const [field, label] of labels) {
      const at = pieces.findIndex((t) => same(t, String(label)));
      const next = at >= 0 ? pieces[at + 1] : undefined;
      // The text after a label is its value, unless it is the next label or reads as one (ends in a colon, like
      // "You must be from one of the following countries:"): then the page left this one empty (WJ-914).
      if (next && !known.has(norm(next)) && !/:\s*$/.test(next)) put(field, next.slice(0, 300));
    }
  }
  for (const [field, words] of Object.entries(cfg.links ?? {})) {
    if (!field.startsWith("attr.")) continue;
    for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      if (decodeEntities(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().toLowerCase() !== String(words).toLowerCase()) continue;
      const href = decodeEntities(m[1].match(/\bhref=["']([^"']+)["']/i)?.[1] ?? "");
      if (/^https:\/\/[^\s]+$/i.test(href)) put(field, href.slice(0, 300));
      break;
    }
  }
  if (Object.keys(attributes).length) rec.attributes = attributes;
  return [rec];
}

/** Whether a schema.org type is a scholarship, grant or programme (Scholarships & Projects). */
// A clinic, centre or hospital as its own page states it (schema.org MedicalBusiness and its kinds): read as a business,
// like LocalBusiness. Never Physician or Person: a practice, not a practitioner (Therapists, WJ-980).
const MEDICAL_BUSINESS = /^(MedicalBusiness|MedicalClinic|Hospital|Psychiatric)$/;
const PROGRAM = /ScholarshipProgram|EducationalOccupationalProgram|MonetaryGrant|^Grant$/i;

/** A JSON-LD block as some sites print it, made valid: raw control characters become spaces, and a backslash before a
 * character JSON can't escape (\' or \-) is dropped. Used only after the block failed to parse as written. */
export function lenientJson(text) {
  return text.replace(/[\u0000-\u001f]+/g, " ").replace(/\\(\\|["\/bfnrtu])|\\/g, (m, ok) => (ok ? m : ""));
}

export function parseStructured(html) {
  const out = [];
  // A page's breadcrumb trail (schema.org BreadcrumbList) names the category a business sits in, which a LocalBusiness
  // block alone doesn't: it is kept on that page's business records as `breadcrumb`, without the "Home" crumb.
  const crumbs = [];
  const businesses = new Set();
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld(?:\+|&#x0*2b;|&#0*43;)json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let parsed;
    // Some career sites print raw line breaks and tabs inside the block's strings, or escape an apostrophe (\'), which
    // JSON doesn't allow; a block that fails as written is read again with those control characters as spaces (they are
    // whitespace between tokens) and the stray backslash dropped.
    try { parsed = JSON.parse(match[1].trim()); } catch { try { parsed = JSON.parse(lenientJson(match[1].trim())); } catch { continue; } }
    const walk = (o) => {
      if (Array.isArray(o)) { o.forEach(walk); return; }
      if (!o || typeof o !== "object") return;
      if (o["@graph"]) walk(o["@graph"]);
      const kinds = [o["@type"]].flat().filter(Boolean);
      // A listing page often carries all its listings in one ItemList (or as the page's mainEntity); each is read, so a
      // page gives every listing it shows, not only the page's own (2026-11-07, content scope).
      if (kinds.includes("ItemList") && o.itemListElement) { for (const el of [o.itemListElement].flat()) walk(el?.item && typeof el.item === "object" ? el.item : el); return; }
      if (o.mainEntity && typeof o.mainEntity === "object") walk(o.mainEntity);
      if (kinds.includes("BreadcrumbList") && !crumbs.length) {
        for (const i of [o.itemListElement].flat()) {
          const name = typeof i?.name === "string" ? i.name : i?.item?.name;
          if (typeof name === "string" && name.trim()) crumbs.push(name.replace(/\s+/g, " ").trim().slice(0, 80));
        }
        return;
      }
      if (!kinds.some((k) => PROGRAM.test(String(k)) || /JobPosting|Event|Product|Service/i.test(String(k)) || BUSINESS_TYPES.test(String(k)) || MEDICAL_BUSINESS.test(String(k)))) return;
      const first = (v) => (Array.isArray(v) ? v[0] : v);
      const org = first(o.hiringOrganization || o.organizer || o.seller || o.provider || o.brand || o.publisher);
      // An event's place may be a list (a venue and its stream): the first one with an address, else the first.
      const places = [o.jobLocation || o.location || o.availableAtOrFrom].flat().filter(Boolean);
      const place = places.find((x) => typeof x === "string" || x?.address) ?? places[0];
      const event = kinds.some((k) => /Event/i.test(String(k)) && !/JobPosting/i.test(String(k)));
      const business = !event && kinds.some((k) => BUSINESS_TYPES.test(String(k)) || MEDICAL_BUSINESS.test(String(k)));
      if (business) { const rec = businessRecord(o); businesses.add(rec); out.push(rec); return; }
      if (kinds.some((k) => PROGRAM.test(String(k)))) {
        // A scholarship, grant or programme: who offers it, and its deadline and amount as stated.
        const giver = first(o.provider || o.funder || o.sponsor || o.offeredBy || o.educationalProgramProvider);
        const amount = first(o.amount || o.financialAidEligible || o.offers);
        const value = typeof amount === "object" ? amount?.value ?? amount?.price : amount;
        const attributes = {};
        if (o.applicationDeadline) attributes.deadline = String(o.applicationDeadline).slice(0, 40);
        if (o.applicationStartDate) attributes.opensOn = String(o.applicationStartDate).slice(0, 40);
        if (["string", "number"].includes(typeof value)) attributes.amount = value;
        const currency = typeof amount === "object" ? amount?.currency ?? amount?.priceCurrency : undefined;
        if (typeof currency === "string") attributes.currency = currency;
        out.push({ id: o.identifier?.value || o.identifier || o.url, title: o.name || o.title, organization: typeof giver === "string" ? giver : giver?.name, location: typeof place === "string" ? place : place?.address?.addressCountry || place?.name || "", description: String(o.description || ""), canonicalUrl: o.url || o.sameAs, publishedAt: o.datePublished || null, ...(Object.keys(attributes).length ? { attributes } : {}) });
        return;
      }
      out.push({ id: o.identifier?.value || o.identifier || o.url, title: o.title || o.name, organization: typeof org === "string" ? org : org?.name, location: typeof place === "string" ? place : place?.address?.addressLocality || (typeof place?.address === "string" ? place.address : "") || place?.name || "", description: String(o.description || ""), canonicalUrl: o.url || o.sameAs, publishedAt: o.datePosted || o.datePublished || o.startDate || null, ...(event ? { attributes: eventAttributes(o) } : {}) });
    };
    walk(parsed);
    if (out.length >= 500) break;
  }
  const trail = crumbs.filter((c) => !/^home$/i.test(c)).slice(0, 6).join(" › "); // "›", not ">": stored text drops "<" and ">" (core.mjs plainText)
  if (trail) for (const rec of businesses) rec.attributes.breadcrumb = trail;
  return out.slice(0, 500);
}
/**
 * Public Overpass servers (OpenStreetMap queries). The main one is often too busy from a cloud server (timeouts, then
 * 429 "too many requests"; 2026-11-02), so each source starts on one of them (spread by its id) and a query a server
 * refuses or fails moves to the next while time remains. Their usage policies are on Setup to-do (owner decision).
 */
export const OVERPASS_HOSTS = Object.freeze(["overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems"]);
const isOverpass = (u) => { try { return OVERPASS_HOSTS.includes(new URL(u).hostname); } catch { return false; } };
export function overpassOrder(seed) {
  let h = 0;
  for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const start = h % OVERPASS_HOSTS.length;
  return OVERPASS_HOSTS.map((_, k) => OVERPASS_HOSTS[(start + k) % OVERPASS_HOSTS.length]);
}
async function getVia(u, opts, get, seed, deadline, now) {
  if (!isOverpass(u)) return get(u, opts);
  let last;
  for (const [k, host] of overpassOrder(seed).entries()) {
    if (k > 0 && now() > deadline) break;
    const x = new URL(u);
    x.hostname = host;
    try { return await get(x.toString(), opts?.origin ? { ...opts, origin: host } : opts); }
    catch (e) { last = e; if (e?.code !== "SOURCE_UNAVAILABLE" && e?.code !== "SOURCE_TIMEOUT") throw e; }
  }
  throw last;
}
export async function fetchRecords(source, deps = {}) {
  if (!source.termsReviewed || !source.redistributionAllowed || !["terms_permit", "granted_in_writing"].includes(source.permission)) throw new ApiError(403, "SOURCE_NOT_PERMITTED", "Permission missing");
  if (source.kind === "crawl") return crawlRecords(source, deps);
  if (source.kind === "json_api" && (source.nextPath || source.pageParam)) return pagedRecords(source, deps);
  const policy = source.kind === "structured" ? await (deps.robots ?? checkRobots)(source) : null;
  const get = deps.get ?? safeGet;
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  let items;
  let read = 0, failed = 0;
  if (source.kind === "json_api") {
    // The source URL, then any further files on the same host (a dataset split by topic or year), a second apart.
    const urls = [source.url, ...(source.extraUrls ?? [])];
    const started = now();
    items = [];
    for (const [i, u] of urls.entries()) {
      if (i > 0) { if (now() - started > 40000) break; await sleep(source.requestDelayMs ?? 1000); }
      read++;
      let parsed;
      // A refused or failed Overpass query tries the next public server while 25 s of the source's budget remain.
      try { parsed = JSON.parse(await getVia(u, i > 0 ? { origin: new URL(source.url).hostname } : undefined, get, source.id, started + 25000, now)); }
      catch (e) { if (i === 0) throw e.code ? e : new ApiError(502, "INVALID_SOURCE", "Source did not return JSON"); failed++; continue; }
      const list = source.itemsPath.split(".").filter(Boolean).reduce((v, k) => v?.[k], parsed);
      if (!Array.isArray(list)) { if (i === 0) throw new ApiError(502, "INVALID_SOURCE", "Configured itemsPath is not an array"); failed++; continue; }
      items.push(...list.slice(0, 500));
    }
  } else if (source.kind === "structured" && source.extraUrls?.length) {
    // Several listing pages of one site (WJ-990: a city's events page each), a delay apart, each allowed by robots.txt
    // and fetched from the source's own host; a page that fails or is disallowed is skipped, the first must load.
    const host = new URL(source.url).hostname;
    const started = now();
    items = [];
    for (const [i, u] of [source.url, ...source.extraUrls].entries()) {
      const at = new URL(u);
      if (i > 0) {
        if (now() - started > 40000) break;
        if (!allowedBy(policy?.rules ?? [], at.pathname + at.search)) { failed++; continue; }
        await sleep(Math.max(source.requestDelayMs ?? 1000, (policy?.crawlDelay ?? 0) * 1000));
      }
      read++;
      let found;
      try { found = parseStructured(await get(u, { origin: host, accept: PAGE_ACCEPT })); }
      catch (e) { if (i === 0) throw e; failed++; continue; }
      for (const item of found) items.push({ ...item, canonicalUrl: item.canonicalUrl || u });
    }
  } else {
    const body = await get(source.url, source.kind === "rss" ? { partial: true } : undefined);
    items = source.kind === "rss" ? parseFeed(body) : parseStructured(body);
  }
  const n = normalizeAll(source, items, new Date(now()).toISOString(), now());
  return { ...n, ...(source.extraUrls?.length ? { crawl: { pages: source.extraUrls.length + 1, read, failed, cursor: null } } : {}) };
}

const dig = (obj, path) => String(path || "").split(".").filter(Boolean).reduce((v, k) => (v && typeof v === "object" ? v[k] : undefined), obj);

/**
 * A JSON API that pages its results (`nextPath` names where the next page's URL is, e.g. `links.next`). A run reads up to
 * `maxPagesPerRun` pages, a second apart, starting where the last run stopped (`crawlCursor`), and only follows next
 * links on the source's own host. When the last page is reached the next run starts again from the first. What a run
 * finds is added to earlier runs' finds, so the whole feed is covered over several runs.
 * A feed paged by a number in its address instead (`pageParam`, e.g. a shop's /products.json?page=N, WJ-913) goes on to
 * the next number while a page has items; an empty page is the end.
 */
export async function pagedRecords(source, deps = {}) {
  const get = deps.get ?? safeGet;
  const sleep = deps.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const started = now();
  const host = new URL(source.url).hostname;
  const perRun = Math.max(1, Math.min(50, source.maxPagesPerRun ?? 5));
  let next = typeof source.crawlCursor === "string" && source.crawlCursor ? source.crawlCursor : source.url;
  const items = [];
  let read = 0, failed = 0, restarted = false;
  while (next && read < perRun) {
    if (read > 0) { if (now() - started > Math.min(40000, deps.budgetMs ?? 40000)) break; await sleep(source.requestDelayMs ?? 1000); }
    let url;
    try { url = new URL(next); } catch { next = null; break; }
    if (url.hostname !== host || url.protocol !== "https:") { next = null; break; }
    read++;
    let parsed;
    try { parsed = JSON.parse(await get(url.toString(), { origin: host })); }
    catch (e) {
      // A saved place that no longer exists (2026-11-05: Helsinki's events failed for days with INVALID_SOURCE: its saved
      // "page 10" of a list that starts today had shrunk away) starts again from the first page, once.
      if (read === 1 && url.toString() !== source.url && !restarted) { restarted = true; read = 0; next = source.url; continue; }
      failed++; if (read === 1) throw e.code ? e : new ApiError(502, "INVALID_SOURCE", "Source did not return JSON"); break;
    }
    const page = dig(parsed, source.itemsPath);
    if (!Array.isArray(page)) {
      if (read === 1 && url.toString() !== source.url && !restarted) { restarted = true; read = 0; next = source.url; continue; }
      if (read === 1) throw new ApiError(502, "INVALID_SOURCE", "Configured itemsPath is not an array"); break;
    }
    // Past the end of a numbered feed on the run's first read: back to the first page at once, not a run with nothing.
    if (source.pageParam && !page.length && read === 1 && url.toString() !== source.url && !restarted) { restarted = true; read = 0; next = source.url; continue; }
    items.push(...page.slice(0, 500));
    if (source.pageParam) {
      // The next number while this page had items; an empty page is past the end, so the next run starts again.
      const at = Number(url.searchParams.get(source.pageParam));
      if (page.length && Number.isInteger(at)) {
        url.searchParams.set(source.pageParam, String(at + 1));
        next = url.toString();
      } else next = null;
    } else {
      const n = dig(parsed, source.nextPath);
      next = typeof n === "string" && n ? new URL(n, url).toString() : null;
    }
  }
  const observedAt = new Date(now()).toISOString();
  const n = normalizeAll(source, items, observedAt, now());

  return { ...n, merge: true, crawl: { pages: null, read, failed, cursor: next } };
}
