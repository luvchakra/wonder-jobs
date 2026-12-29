/**
 * Where a new member came from (WORKS-99; one spec for all WonderApps apps): the kind of place, the tags on our own
 * link and the first public page opened, worked out from the first page of the visit in which they join. Never the full
 * address they came from, search words, an id or anything about their device. Pure, so the browser (which works it out)
 * and the server (which believes nothing the browser sends) use the same rules.
 */
export const SOURCES = ["google", "search", "ai", "youtube", "instagram", "facebook", "linkedin", "whatsapp", "x", "reddit", "email", "wonderapps", "share", "other", "direct"] as const;
export type Source = (typeof SOURCES)[number];

export interface MemberSource {
  source: Source;
  medium: string;
  campaign: string;
  landing: string;
}

/** Other apps' names for places on the list: Instagram itself adds `ig` to a tapped profile link. */
const ALIASES: Record<string, Source> = { ig: "instagram", fb: "facebook" };

/** By the referring website's host name; the first match wins. The same grouping as wonderapps.biz uses. */
const SITES: [RegExp, Source][] = [
  [/(^|\.)(chatgpt|openai|claude|perplexity|copilot\.microsoft|gemini\.google)\./, "ai"],
  [/^mail\.|android\.gm$|(^|\.)outlook\./, "email"],
  [/(^|\.)google\.|googlequicksearchbox/, "google"],
  [/(^|\.)(bing|duckduckgo|yahoo|ecosia|yandex|baidu)\.|^search\.brave\./, "search"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "facebook"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "linkedin"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, "x"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)wonderapps\.biz$/, "wonderapps"],
];
/** Sign-in and payment pages people pass through: they say nothing about where someone came from. */
const PASSED_THROUGH = /^accounts\.(google|youtube)\.|(^|\.)supabase\.co$|(^|\.)(razorpay|stripe)\.com$/;

/** What a tag may hold. Anything else (capitals, spaces, an email address, something long) is dropped whole. */
const TAG = /^[a-z0-9-]{1,40}$/;
const tag = (v: unknown) => (typeof v === "string" && TAG.test(v) ? v : "");

const PAGES = new Set(["/", "/find", "/courses", "/features", "/extension", "/api-reference", "/about", "/contact", "/careers", "/security", "/privacy", "/terms", "/cookies", "/sign-in", "/sign-up"]);
/** Shared listings, jobs, communities, portfolios, careers pages and certificates: the kind of page, never which one. */
const KINDS = /^\/(j|c|p|careers|certificate)\/./;
/** Find without an account, for one module. */
const MODULE_FIND = /^\/find\/[a-z]{2,20}$/;
const MODULE_LISTING = /^\/s\/([a-z]{2,20})\/./;
/**
 * What a member shared, from its public page's address alone: a video, course, job or listing's link carries no tags
 * (owner, 2026-12-29: "just keep the bare minimum"), and only sharing hands it out. The same words the tags held.
 */
const SHARED_KIND: Record<string, string> = { internships: "internship", teaching: "teaching-job", events: "event", services: "service", therapists: "practitioner", marketplace: "listing", scholarships: "scholarship" };
function sharedKind(path: string): string {
  if (/^\/j\/[^/]+\/?$/.test(path)) return "job";
  const [, module, id] = /^\/s\/([a-z]{2,20})\/([^/]+)\/?$/.exec(path) ?? [];
  if (module === "skillup") return /--\d+-\d+$/.test(id) ? "video" : "course";
  return SHARED_KIND[module] ?? "";
}
const COURSE = /^\/courses\/([a-z0-9-]{1,80})$/;

/** The first page opened, from the list of public pages; "other" for anything else. A course page keeps its name. */
export function landingOf(path: string): string {
  const p = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (PAGES.has(p) || COURSE.test(p)) return p;
  if (MODULE_FIND.test(p)) return "/find";
  const listing = MODULE_LISTING.exec(p);
  if (listing) return `/s/${listing[1]}`;
  const kind = KINDS.exec(p);
  return kind ? `/${kind[1]}` : "other";
}
const LANDING = /^\/(j|c|p|certificate)$|^\/s\/[a-z]{2,20}$/;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** The tags on the address. A page that needs an account sends its visitor to sign in, with the address they wanted in `next`. */
function tagsOn(url: URL): URLSearchParams {
  if (url.searchParams.has("utm_source")) return url.searchParams;
  const next = url.pathname.startsWith("/sign-") ? url.searchParams.get("next") : null;
  if (!next?.startsWith("/")) return url.searchParams;
  try {
    return new URL(next, url.origin).searchParams;
  } catch {
    return url.searchParams;
  }
}

/** The first page of a visit, as the browser has it: its address and the page before it. */
export function sourceOf(address: string, referrer: string): MemberSource {
  const url = new URL(address);
  const tags = tagsOn(url);
  const named = tag(tags.get("utm_source"));
  const from = hostOf(referrer);
  let source: Source = "direct";
  if (named) source = ALIASES[named] ?? (SOURCES as readonly string[]).find((s): s is Source => s === named) ?? "other";
  else if (from && from !== url.hostname && !PASSED_THROUGH.test(from)) source = SITES.find(([re]) => re.test(from))?.[1] ?? "other";
  // Our own site's links carry no tags: there it is our advert or app list, on another of our apps just that app.
  if (!named && source === "wonderapps") return { source, medium: /^(www\.)?wonderapps\.biz$/.test(from) ? "ad" : "", campaign: "", landing: landingOf(url.pathname) };
  // Opened from another page of ours, it wasn't a shared link.
  const shared = !named && from !== url.hostname && sharedKind(url.pathname);
  if (shared) return { source: "share", medium: "member", campaign: shared, landing: landingOf(url.pathname) };
  // Instagram's own tags on a profile link; ours would say profile and bio.
  const bio = tags.get("utm_content") === "link_in_bio";
  return { source, medium: bio ? "profile" : tag(tags.get("utm_medium")), campaign: bio ? "bio" : tag(tags.get("utm_campaign")), landing: landingOf(url.pathname) };
}

/** What a browser sent, checked against the lists; null when it names no known source. `isCourse` says which course pages exist. */
export function readSource(raw: unknown, isCourse: (slug: string) => boolean): MemberSource | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const source = SOURCES.find((s) => s === r.source);
  if (!source) return null;
  const at = typeof r.landing === "string" ? r.landing : "";
  const course = COURSE.exec(at);
  const landing = PAGES.has(at) || LANDING.test(at) || (course && isCourse(course[1])) ? at : "other";
  return { source, medium: tag(r.medium), campaign: tag(r.campaign), landing };
}

/** A link a member shares whose address doesn't say so by itself (a portfolio, a community, a team's invitation; never a job, listing or course): `what` is the kind of thing ("job", "teaching job"), never which one or whose. */
export function sharedLink(url: string, what: string): string {
  const campaign = what.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const [head, hash] = url.split("#", 2);
  return `${head}${head.includes("?") ? "&" : "?"}utm_source=share&utm_medium=member&utm_campaign=${campaign}${hash ? `#${hash}` : ""}`;
}
