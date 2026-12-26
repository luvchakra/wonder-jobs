/**
 * A member's portfolio page (owner, 2026-12-23: "a shareable portfolio page, showing your resume and achievements in a
 * very professional and customisable manner"). This file is the rules, with no storage:
 *   - the draft: the member's choices (template, order, who sees each section, which entries show, their own additions);
 *   - `buildPortfolio`: the page those choices give from their real data. The browser's preview and the server's publish
 *     both call it, and publishing is refused when the two differ, so what was previewed is what goes out;
 *   - `visibleTo`: what one viewer gets of it. A hidden section or entry is never in the page at all.
 * Nothing is invented: an empty section isn't shown. Email shows only if the member turns it on; phone and address never.
 */
import type { CareerDNA } from "@/domain/career/types";
import { historyOf } from "@/domain/career/history";
import { hashKey } from "@/lib/ids";
import { NET_STATUSES, type NetStatus } from "@/domain/network/network";
import { ACCENT_IDS, TEMPLATES, suggestedTemplate, templateById, type AccentId, type FontId } from "./templates";

export type SectionId = "about" | "offers" | "highlights" | "work" | "experience" | "skills" | "courses" | "listings" | "certifications" | "education" | "publications" | "posts" | "interests" | "communities" | "links";
export const SECTIONS: { id: SectionId; label: string; /** Where its entries come from, or how to add one. */ from: string }[] = [
  { id: "about", label: "About", from: "Your Career Profile's summary, unless you write one here" },
  { id: "offers", label: "What I do", from: "Written with the first version of your page; change or add your own" },
  { id: "highlights", label: "Achievements", from: "Results with numbers and honours in your Career Profile, and any you add" },
  { id: "work", label: "Projects and work", from: "Projects in your Career Profile, and work you add with a picture" },
  { id: "experience", label: "Experience", from: "Your Career Profile" },
  { id: "skills", label: "Skills", from: "Your Career Profile" },
  { id: "courses", label: "Completed courses", from: "Skill Up courses you finished, with your certificates" },
  { id: "listings", label: "Work with me", from: "What you offer on WonderWorks now: services, classes and events" },
  { id: "certifications", label: "Certifications", from: "Your Career Profile" },
  { id: "education", label: "Education", from: "Your Career Profile" },
  { id: "publications", label: "Publications", from: "Your Career Profile" },
  { id: "posts", label: "Recent posts", from: "Posts you addressed to everyone on the network" },
  { id: "interests", label: "Interests", from: "What you do across WonderWorks, and any you add" },
  { id: "communities", label: "Communities", from: "Public communities you're in" },
  { id: "links", label: "Links and contact", from: "Your Career Profile's links, and any you add" },
];
export const SECTION_IDS = SECTIONS.map((s) => s.id);
const LABEL = new Map(SECTIONS.map((s) => [s.id, s.label]));

export type Audience = "public" | "network" | "connections" | "hidden";
export const AUDIENCES: { id: Audience; label: string }[] = [
  { id: "public", label: "Anyone" },
  { id: "network", label: "Network members" },
  { id: "connections", label: "My connections" },
  { id: "hidden", label: "Hidden" },
];
export type OpenTo = Exclude<Audience, "hidden">;
/** Who is looking, from the least known to the member themselves. */
export type ViewerLevel = 0 | 1 | 2 | 3;
export const LEVEL = { public: 0, network: 1, connection: 2, self: 3 } as const satisfies Record<string, ViewerLevel>;
const NEEDS: Record<Audience, number> = { public: 0, network: 1, connections: 2, hidden: 9 };
export const maySee = (a: Audience, level: ViewerLevel) => NEEDS[a] <= level;
/** Communities say where a member spends time, and posts were written for the network, so both start there, not on the web. */
export const DEFAULT_AUDIENCE: Record<SectionId, Audience> = { about: "public", offers: "public", highlights: "public", work: "public", experience: "public", skills: "public", courses: "public", listings: "public", certifications: "public", education: "public", publications: "public", posts: "network", interests: "public", communities: "network", links: "public" };

export interface CustomEntry {
  id: string;
  title: string;
  detail: string;
  url: string;
  /** A picture the member added (work only). */
  image: string;
}
/** How the page's words were first written, by one press of the member's. The words themselves are the draft's own fields. */
export interface StoryNote {
  by: "ai" | "rules";
  at: string;
  /** The sections it was written from: all of them were open to everyone who may open the page. */
  from: SectionId[];
}
export interface PortfolioDraft {
  /** Null until the member first asks for the page to be written. */
  story: StoryNote | null;
  /** The page's opening line, and the last thing it says; "" shows none. */
  tagline: string;
  closing: string;
  /** A project's or job's story in a sentence or two, by entry key; it replaces that entry's own description. */
  notes: Record<string, string>;
  /** Visitors with an account may like the page and comment on it. */
  talk: boolean;
  template: string;
  /** "" follows the template. */
  accent: AccentId | "";
  font: FontId | "";
  slug: string;
  openTo: OpenTo;
  /** Search engines may list it; only while anyone may open it. Off until the member turns it on. */
  indexable: boolean;
  /** The member's own words here; "" uses the Career Profile's. */
  headline: string;
  about: string;
  photo: boolean;
  location: boolean;
  /** A Connect button leading to their network profile. */
  connect: boolean;
  statuses: NetStatus[];
  order: SectionId[];
  audience: Record<SectionId, Audience>;
  titles: Partial<Record<SectionId, string>>;
  /** Entries turned off, and suggested ones (off to begin with) turned on, by key. */
  off: string[];
  on: string[];
  offers: CustomEntry[];
  achievements: CustomEntry[];
  work: CustomEntry[];
  links: CustomEntry[];
  interests: string[];
}

/** One entry as the page shows it. */
export interface PortfolioItem {
  key: string;
  title: string;
  sub?: string;
  when?: string;
  text?: string;
  points?: string[];
  tags?: string[];
  url?: string;
  /** What the link says, when it isn't the title itself. */
  linkLabel?: string;
  /** `pm_…`: a picture the member added; `/courses/…`: a course's own. */
  image?: string;
  /** Backed by WonderWorks' own record (a Skill Up certificate). */
  verified?: true;
}
/** An entry the member may show, before their choice. `auto` false: suggested, and off until they turn it on. */
export type SourceItem = PortfolioItem & { auto: boolean; /** Said beside it in the editor, never on the page. */ why?: string };

/** The member's real data, read on the server, by section. */
export interface PortfolioSources {
  name: string;
  headline: string;
  location: string;
  about: string;
  hasPhoto: boolean;
  onNetwork: boolean;
  items: Partial<Record<SectionId, SourceItem[]>>;
}

export interface PortfolioSection {
  id: SectionId;
  title: string;
  audience: OpenTo;
  text?: string;
  items: PortfolioItem[];
}
export interface PortfolioContent {
  v: 1;
  template: string;
  accent: AccentId;
  font: FontId;
  name: string;
  headline: string;
  tagline?: string;
  closing?: string;
  location: string;
  photo: boolean;
  connect: boolean;
  /** Absent on a page published before likes and comments: they're on. */
  talk?: boolean;
  statuses: NetStatus[];
  sections: PortfolioSection[];
}

export const MAX_CUSTOM = 12;
export const MAX_NOTE = 400;
export const MAX_IMAGES = 24;
export const IMAGE_ID = /^pm_[A-Za-z0-9_-]{6,40}$/;
export const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const RESERVED = new Set(["admin", "wonderworks", "wonderjobs", "support", "help", "official", "team", "security", "billing", "login", "sign-in", "api", "app"]);

export function slugify(name: string): string {
  const s = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return s;
}
/** Why an address can't be used, or "" when it can. */
export function slugProblem(slug: string): string {
  if (!SLUG.test(slug)) return "Use 3 to 40 letters, numbers and dashes.";
  if (RESERVED.has(slug)) return "That address is kept for WonderWorks. Try another.";
  return "";
}

/** An http(s) address, tidied; "" for anything else, so a link can never run script. */
export function safeUrl(raw: unknown): string {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!t || t.length > 500) return "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".") && !u.username && !u.password ? u.toString() : "";
  } catch {
    return "";
  }
}

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, n) : "");
const oneOf = <T extends string>(v: unknown, all: readonly T[], dflt: T): T => (all.includes(v as T) ? (v as T) : dflt);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const words = (v: unknown, n: number, max: number) => [...new Set(list(v).map((x) => clip(x, n)).filter(Boolean))].slice(0, max);
const FONTS: readonly (FontId | "")[] = ["", "sans", "grotesk", "serif", "display", "mono"];

/** The template's own order: what it leads with, then everything else as usual. */
export const orderOf = (template: string): SectionId[] => {
  // What they do belongs right after who they are, wherever a template puts that.
  const lead = templateById(template).lead.flatMap((s): SectionId[] => (s === "about" ? [s, "offers"] : [s]));
  return [...lead, ...SECTION_IDS.filter((s) => !lead.includes(s))];
};

export function defaultDraft(src: Pick<PortfolioSources, "name" | "headline" | "items">): PortfolioDraft {
  const template = suggestedTemplate({ headline: src.headline, experience: src.items.experience?.length ?? 0, education: src.items.education?.length ?? 0 });
  return { story: null, tagline: "", closing: "", notes: {}, talk: true, template, accent: "", font: "", slug: slugify(src.name), openTo: "public", indexable: false, headline: "", about: "", photo: true, location: true, connect: true, statuses: [], order: orderOf(template), audience: { ...DEFAULT_AUDIENCE }, titles: {}, off: [], on: [], offers: [], achievements: [], work: [], links: [], interests: [] };
}

function entries(v: unknown, prefix: string): CustomEntry[] {
  const seen = new Set<string>();
  return list(v)
    .slice(0, MAX_CUSTOM)
    .map((raw, i) => {
      const e = (raw ?? {}) as Record<string, unknown>;
      let id = typeof e.id === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(e.id) ? e.id : `${prefix}${i}`;
      while (seen.has(id)) id = `${id.slice(0, 36)}-${i}`;
      seen.add(id);
      return { id, title: clip(e.title, 120), detail: clip(e.detail, 600), url: clip(e.url, 500), image: typeof e.image === "string" && IMAGE_ID.test(e.image) ? e.image : "" };
    });
}

/** Caps and cleans a draft from the browser or storage. An unknown audience becomes Hidden, never something wider. */
export function cleanDraft(raw: unknown, base: PortfolioDraft): PortfolioDraft {
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<Record<keyof PortfolioDraft, unknown>>;
  const aud = (r.audience ?? {}) as Record<string, unknown>;
  const audience = Object.fromEntries(SECTION_IDS.map((id) => [id, aud[id] === undefined ? DEFAULT_AUDIENCE[id] : oneOf(aud[id], ["public", "network", "connections", "hidden"] as const, "hidden")])) as Record<SectionId, Audience>;
  const template = TEMPLATES.some((t) => t.id === r.template) ? (r.template as string) : base.template;
  const order = [...new Set(list(r.order).filter((x): x is SectionId => SECTION_IDS.includes(x as SectionId)))];
  const titles = (r.titles ?? {}) as Record<string, unknown>;
  const st = r.story && typeof r.story === "object" ? (r.story as Partial<StoryNote>) : null;
  const notes = r.notes && typeof r.notes === "object" ? Object.entries(r.notes as Record<string, unknown>) : [];
  const openTo = r.openTo === undefined ? base.openTo : oneOf(r.openTo, ["public", "network", "connections"] as const, "connections");
  return {
    story: st ? { by: st.by === "ai" ? "ai" : "rules", at: clip(st.at, 40), from: SECTION_IDS.filter((id) => list(st.from).includes(id)) } : null,
    tagline: clip(r.tagline, 200),
    closing: clip(r.closing, 200),
    notes: Object.fromEntries(notes.slice(0, 60).map(([k, v]) => [k.slice(0, 120), clip(v, MAX_NOTE)] as const).filter(([, v]) => v)),
    talk: r.talk !== false,
    template,
    accent: oneOf(r.accent, ["", ...ACCENT_IDS] as const, ""),
    font: oneOf(r.font, FONTS, ""),
    slug: clip(r.slug, 40).toLowerCase(),
    openTo,
    indexable: r.indexable === true && openTo === "public",
    headline: clip(r.headline, 160),
    about: clip(r.about, 2000),
    photo: r.photo !== false,
    location: r.location !== false,
    connect: r.connect !== false,
    statuses: NET_STATUSES.map((s) => s.id).filter((id) => list(r.statuses).includes(id)),
    order: [...order, ...orderOf(template).filter((s) => !order.includes(s))],
    audience,
    titles: Object.fromEntries(SECTION_IDS.map((id) => [id, clip(titles[id], 40)] as const).filter(([, t]) => t)),
    off: words(r.off, 120, 400),
    on: words(r.on, 120, 200),
    offers: entries(r.offers, "o"),
    achievements: entries(r.achievements, "a"),
    work: entries(r.work, "w"),
    links: entries(r.links, "l"),
    interests: words(r.interests, 50, 20),
  };
}

/** Whether an entry shows: on unless turned off; a suggested one only once turned on. */
export const isOn = (d: Pick<PortfolioDraft, "off" | "on">, i: Pick<SourceItem, "key" | "auto">) => (i.auto ? !d.off.includes(i.key) : d.on.includes(i.key));

/** The member's own additions, in the shape every other entry has. */
export function customItems(d: PortfolioDraft, id: SectionId): PortfolioItem[] {
  const own = (e: CustomEntry): PortfolioItem => ({ key: `own:${e.id}`, title: e.title, ...(e.detail ? { text: e.detail } : {}), ...(safeUrl(e.url) ? { url: safeUrl(e.url) } : {}), ...(e.image ? { image: e.image } : {}) });
  if (id === "offers") return d.offers.filter((e) => e.title).map(own);
  if (id === "highlights") return d.achievements.filter((e) => e.title).map(own);
  if (id === "work") return d.work.filter((e) => e.title).map(own);
  if (id === "links") return d.links.filter((e) => safeUrl(e.url)).map((e) => own({ ...e, title: e.title || new URL(safeUrl(e.url)).hostname.replace(/^www\./, ""), detail: "", image: "" }));
  if (id === "interests") return d.interests.map((t) => ({ key: `own:${t}`, title: t }));
  return [];
}

/** An entry with exactly the page's fields, in one fixed order, so the same page always reads (and hashes) the same. */
const shown = (i: PortfolioItem): PortfolioItem => ({
  key: i.key,
  title: i.title,
  ...(i.sub ? { sub: i.sub } : {}),
  ...(i.when ? { when: i.when } : {}),
  ...(i.text ? { text: i.text } : {}),
  ...(i.points?.length ? { points: [...i.points] } : {}),
  ...(i.tags?.length ? { tags: [...i.tags] } : {}),
  ...(i.url ? { url: i.url } : {}),
  ...(i.linkLabel ? { linkLabel: i.linkLabel } : {}),
  ...(i.image ? { image: i.image } : {}),
  ...(i.verified ? { verified: true as const } : {}),
});

export function buildPortfolio(d: PortfolioDraft, src: PortfolioSources): PortfolioContent {
  const t = templateById(d.template);
  const picked = (id: SectionId): PortfolioItem[] => {
    const own = customItems(d, id);
    const from = (src.items[id] ?? []).filter((i) => isOn(d, i));
    const seen = new Set(own.map((i) => i.title.toLowerCase()));
    return [...own, ...(id === "interests" ? from.filter((i) => !seen.has(i.title.toLowerCase())) : from)].map(shown);
  };
  // A result shown under Achievements isn't said again under its job, for anyone who sees both.
  const wins = NEEDS[d.audience.highlights] <= NEEDS[d.audience.experience] ? new Set(picked("highlights").map((i) => i.title)) : new Set<string>();
  const sections = d.order.flatMap((id): PortfolioSection[] => {
    const audience = d.audience[id];
    if (audience === "hidden") return [];
    const title = d.titles[id] || LABEL.get(id)!;
    if (id === "about") {
      const text = d.about || src.about;
      return text ? [{ id, title, audience, text, items: [] }] : [];
    }
    let items = picked(id);
    if (id === "experience" || id === "work") items = items.map((i) => (d.notes[i.key] ? shown({ ...i, text: d.notes[i.key] }) : i));
    if (id === "experience" && wins.size) items = items.map((i) => (i.points ? shown({ ...i, points: i.points.filter((p) => !wins.has(p)) }) : i));
    return items.length ? [{ id, title, audience, items }] : [];
  });
  return {
    v: 1,
    template: t.id,
    accent: d.accent || t.accent,
    font: d.font || t.font,
    name: src.name,
    headline: d.headline || src.headline,
    ...(d.tagline ? { tagline: d.tagline } : {}),
    ...(d.closing ? { closing: d.closing } : {}),
    location: d.location ? src.location : "",
    photo: d.photo && src.hasPhoto,
    connect: d.connect,
    talk: d.talk,
    statuses: [...d.statuses],
    sections,
  };
}

/** What the owner's preview needs to lead to the same places as the live page would. */
export interface PreviewAround {
  /** Courses with a public page. */
  courses: string[];
  /** Skill Up topics with a course: one without an account could open, and one this member could. */
  topics: { anyone: string[]; member: string[] };
  /** The owner's network profile: for someone who isn't connected, when it can be opened, and for a connection. */
  networkId?: { others?: string; connections: string };
}

/** The page one viewer gets: only the sections open to them. */
export function visibleTo(c: PortfolioContent, level: ViewerLevel): PortfolioContent {
  return { ...c, sections: c.sections.filter((s) => maySee(s.audience, level)) };
}

/** What a preview and a publish must agree on: the page itself, and who may open it, where. */
export const portfolioHash = (c: PortfolioContent, d: Pick<PortfolioDraft, "slug" | "openTo" | "indexable">): string => {
  const s = JSON.stringify([c, d.slug, d.openTo, d.indexable]);
  return `${hashKey(s)}-${s.length}`;
};

/* ---- from the Career Profile ---------------------------------------------------------------------------------- */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const date = (s?: string) => {
  const m = /^(\d{4})-(\d{2})/.exec(s ?? "");
  return m ? `${MONTHS[Number(m[2]) - 1] ?? ""} ${m[1]}`.trim() : (s ?? "").trim();
};
const span = (from?: string, to?: string, now?: boolean) => [date(from), now ? "Present" : date(to)].filter(Boolean).join(" – ");
const MAX_WINS = 4;

type CareerItems = Pick<PortfolioSources, "name" | "headline" | "location" | "about"> & { items: PortfolioSources["items"]; industries: string[] };

/** Everything the Career Profile (filled from the member's résumé, or typed) can put on the page. */
export function careerSources(dna: CareerDNA): CareerItems {
  const h = historyOf(dna);
  const wins = h.experience.flatMap((e) => (e.bullets ?? []).filter((b) => /\d/.test(b.text) && b.text.trim().length <= 220).map((b) => ({ key: `win:${b.id}`, title: b.text.trim(), sub: [e.title, e.employer].filter(Boolean).join(", ") })));
  const honours = h.education.flatMap((e) => (e.honors ?? []).filter((x) => x.trim()).map((x, i) => ({ key: `hon:${e.id}:${i}`, title: x.trim(), sub: e.institution })));
  const link = (key: string, title: string, url?: string, why?: string): SourceItem[] => (safeUrl(url) ? [{ key, title, url: safeUrl(url), auto: true, ...(why ? { why } : {}) }] : []);
  return {
    name: clip(dna.name, 80),
    headline: clip(dna.headline, 160),
    location: clip(h.contact.location || dna.preferredLocations?.[0], 80),
    about: clip(h.summary, 2000),
    industries: (dna.industries ?? []).filter(Boolean),
    items: {
      highlights: [...honours.map((x) => ({ ...x, auto: true })), ...wins.map((x, i) => ({ ...x, auto: i < MAX_WINS }))].slice(0, 30),
      experience: h.experience.slice(0, 20).map((e) => ({ key: `exp:${e.id}`, title: clip(e.title, 120) || clip(e.employer, 120), sub: [e.title ? e.employer : "", e.location].filter(Boolean).join(", "), when: span(e.startDate, e.endDate, e.current), text: clip(e.summary, 800), points: (e.bullets ?? []).map((b) => b.text.trim()).filter(Boolean).slice(0, 12), auto: true })),
      education: h.education.slice(0, 12).map((e) => ({ key: `edu:${e.id}`, title: [e.degree, e.field].filter(Boolean).join(", ") || e.institution, sub: e.degree || e.field ? e.institution : "", when: span(e.startDate, e.endDate), auto: true })),
      certifications: h.certifications.slice(0, 30).map((c) => ({ key: `cert:${c.id}`, title: c.name, sub: c.issuer, when: date(c.issueDate), ...(safeUrl(c.url) ? { url: safeUrl(c.url) } : {}), auto: true })),
      work: h.projects.slice(0, 20).map((p) => ({ key: `proj:${p.id}`, title: p.name, text: clip(p.description, 800), points: (p.bullets ?? []).map((b) => b.text.trim()).filter(Boolean).slice(0, 8), tags: (p.technologies ?? []).slice(0, 10), ...(safeUrl(p.url) ? { url: safeUrl(p.url) } : {}), auto: true })),
      publications: h.publications.slice(0, 40).map((p) => ({ key: `pub:${p.id}`, title: p.title, sub: [(p.authors ?? []).join(", "), p.publication].filter(Boolean).join(". "), when: date(p.date), ...(safeUrl(p.url) ? { url: safeUrl(p.url) } : {}), auto: true })),
      skills: dna.skills.map((s) => s.name.trim()).filter(Boolean).slice(0, 60).map((name) => ({ key: `skill:${name.toLowerCase()}`, title: name, auto: true })),
      links: [
        ...link("link:linkedin", "LinkedIn", h.contact.linkedinUrl),
        ...link("link:portfolio", "Portfolio", h.contact.portfolioUrl),
        ...link("link:website", "Website", h.contact.websiteUrl),
        ...(h.contact.email && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(h.contact.email.trim()) ? [{ key: "link:email", title: h.contact.email.trim(), url: `mailto:${h.contact.email.trim()}`, auto: false, why: "Everyone who can see this section sees your address" }] : []),
      ],
    },
  };
}

/* ---- interests, from what the member does across WonderWorks ---------------------------------------------------- */

/**
 * What using a module says about someone, in words fit for a public page. Left out on purpose: Therapists (health is
 * private, so it is never even suggested) and Buy & Sell (shopping isn't an interest).
 */
export const MODULE_INTERESTS: Record<string, string> = {
  events: "Events and meetups",
  teaching: "Teaching",
  internships: "Internships",
  scholarships: "Scholarships and projects",
  services: "Freelance work",
  cofounders: "Building a startup",
};
/** Modules whose own searches read as interests ("pottery", "open source"); the others' would say what someone is after. */
const SEARCH_INTERESTS = ["events", "scholarships"];

export interface ModuleUse {
  saved: number;
  responses: number;
  searches: string[];
}

/**
 * Interests to choose from. Those the member wrote down (their Career Profile) or chose to learn (Skill Up) show unless
 * turned off; those only inferred from using a module are suggestions, off until the member turns each one on.
 */
export function interestSources(o: { industries: string[]; research: string[]; learning: string[]; modules: Record<string, ModuleUse> }): SourceItem[] {
  const out: SourceItem[] = [];
  const seen = new Set<string>();
  const add = (title: string, auto: boolean, why: string) => {
    const t = clip(title, 50);
    const k = t.toLowerCase();
    if (!t || seen.has(k)) return;
    seen.add(k);
    out.push({ key: `int:${k}`, title: t, auto, why });
  };
  o.research.forEach((x) => add(x, true, "Career Profile"));
  o.industries.forEach((x) => add(x, true, "Career Profile"));
  o.learning.forEach((x) => add(x, true, "Skill Up"));
  for (const [id, label] of Object.entries(MODULE_INTERESTS)) {
    const m = o.modules[id];
    if (m && (m.saved || m.responses || m.searches.length)) add(label, false, m.saved || m.responses ? "From what you saved" : "From your searches");
  }
  for (const id of SEARCH_INTERESTS) (o.modules[id]?.searches ?? []).slice(0, 5).forEach((q) => add(q.charAt(0).toUpperCase() + q.slice(1), false, "You searched this"));
  return out.slice(0, 40);
}
