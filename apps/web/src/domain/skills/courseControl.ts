import type { PaidPlanId } from "@/domain/billing/plans";
import { INTERESTS, LEVELS } from "./courseCatalogue";
import { cleanCoupons, cleanPricing, priceNow, rupees, type Coupon, type CoursePricing } from "./coursePrice";
import { lessonsOf, type Course, type CourseLevel, type InterestId } from "./courses";

/**
 * What a platform admin has set for Skill Up's courses (owner, 2026-12-23: "give me full control on these courses and
 * their accessibility to the users"): who may open each one, from when, how it's described, which lessons are on, and
 * the order. A course nobody has touched keeps what its own entry says, so a new one still opens as it was published.
 */
export type CourseAccess = "everyone" | "buy" | "plan" | "people" | "hidden";
export const COURSE_ACCESS: { id: CourseAccess; label: string; hint: string }[] = [
  { id: "everyone", label: "Everyone", hint: "Every signed-in member, free." },
  { id: "buy", label: "One-time price", hint: "Members pay once and keep it. Everyone sees it listed with its price." },
  { id: "plan", label: "Paid plan", hint: "Members on the plan you choose, or a higher one." },
  { id: "people", label: "Chosen people", hint: "Only the email addresses you list." },
  { id: "hidden", label: "Hidden", hint: "Only platform admins." },
];

export interface CourseSetting {
  access?: CourseAccess;
  /** With access "plan": the lowest plan that opens it. */
  plan?: PaidPlanId;
  /** With access "buy": what it costs. */
  pricing?: CoursePricing;
  /** With access "people": their account emails, in lower case. */
  people?: string[];
  /** Hidden from members until then (ISO). */
  opensAt?: string;
  title?: string;
  summary?: string;
  area?: string;
  level?: CourseLevel;
  interests?: InterestId[];
  skills?: string[];
  /** Ids of the lessons turned off. */
  lessonsOff?: string[];
}
export interface CourseControl {
  courses: Record<string, CourseSetting>;
  /** Slugs in the order to list them; a course not in it follows those that are. */
  order: string[];
  /** Codes that lower the price of courses for sale. */
  coupons?: Coupon[];
  /** A course has been for sale, so members may own some. */
  sold?: true;
}
export const NO_CONTROL: CourseControl = { courses: {}, order: [] };

export const MAX_PEOPLE = 500;
export const COURSE_TEXT = { title: 80, summary: 240, area: 40 } as const;
const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

/** The addresses in a pasted list (commas, semicolons, spaces or lines between them), and what isn't one. */
export function readEmails(text: string): { emails: string[]; wrong: string[] } {
  const parts = [...new Set(text.toLowerCase().split(/[\s,;]+/).filter(Boolean))];
  return { emails: parts.filter((p) => EMAIL.test(p) && p.length <= 254), wrong: parts.filter((p) => !EMAIL.test(p) || p.length > 254) };
}

const texts = (v: unknown, max: number, each: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, each)).filter(Boolean))].slice(0, max) : undefined);

/** Only the settings that exist, in the shapes they take. An access it doesn't know hides the course: a mistake never opens one. */
export function cleanSetting(raw: unknown): CourseSetting {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: CourseSetting = {};
  if (r.access !== undefined && r.access !== null) out.access = COURSE_ACCESS.find((a) => a.id === r.access)?.id ?? "hidden";
  if (out.access === "plan") out.plan = r.plan === "pro" ? "pro" : "max";
  if (out.access === "buy") {
    out.pricing = cleanPricing(r.pricing);
    if (!out.pricing) {
      delete out.pricing;
      out.access = "hidden";
    }
  }
  if (out.access === "people") out.people = readEmails((texts(r.people, MAX_PEOPLE, 254) ?? []).join(" ")).emails;
  if (typeof r.opensAt === "string" && !Number.isNaN(Date.parse(r.opensAt))) out.opensAt = new Date(r.opensAt).toISOString();
  for (const k of ["title", "summary", "area"] as const) {
    const v = typeof r[k] === "string" ? r[k].replace(/\s+/g, " ").trim().slice(0, COURSE_TEXT[k]) : "";
    if (v) out[k] = v;
  }
  const level = LEVELS.find((l) => l.id === r.level)?.id;
  if (level) out.level = level;
  const interests = Array.isArray(r.interests) ? r.interests.filter((x, i, all): x is InterestId => INTERESTS.some((t) => t.id === x) && all.indexOf(x) === i) : [];
  if (interests.length) out.interests = interests;
  const skills = texts(r.skills, 40, 60);
  if (skills) out.skills = skills;
  const off = texts(r.lessonsOff, 200, 12);
  if (off?.length) out.lessonsOff = off;
  return out;
}

export function cleanControl(raw: unknown): CourseControl {
  const r = (raw && typeof raw === "object" ? raw : {}) as { courses?: unknown; order?: unknown; coupons?: unknown };
  const coupons = cleanCoupons(r.coupons);
  const courses = r.courses && typeof r.courses === "object" ? Object.entries(r.courses).map(([slug, s]) => [slug, cleanSetting(s)] as const) : [];
  return { courses: Object.fromEntries(courses.filter(([, s]) => Object.keys(s).length)), order: texts(r.order, 1000, 120) ?? [], ...(coupons.length ? { coupons } : {}), ...((r as { sold?: unknown }).sold === true ? { sold: true as const } : {}) };
}

/** Who may open it: what the admin set, else everyone for a course published as live and nobody for a draft. */
export const accessOf = (course: Pick<Course, "status">, s: CourseSetting | undefined): CourseAccess => s?.access ?? (course.status === "live" ? "everyone" : "hidden");

/** The course with the admin's words and lessons in place of its own. A module left without lessons stays, so the numbers its quiz goes by don't move. */
export function withSetting(course: Course, s: CourseSetting | undefined): Course {
  if (!s) return course;
  const off = new Set(s.lessonsOff);
  return {
    ...course,
    title: s.title ?? course.title,
    summary: s.summary ?? course.summary,
    area: s.area ?? course.area,
    level: s.level ?? course.level,
    interests: s.interests ?? course.interests,
    skills: s.skills ?? course.skills,
    modules: off.size ? course.modules.map((m) => ({ ...m, lessons: m.lessons.filter((l) => !off.has(l.id)) })) : course.modules,
    // Its picture has the first title written on it.
    ...(s.title && s.title !== course.title ? { plainCover: true as const } : {}),
    ...(s.access === "buy" || s.access === "plan" ? { charged: true as const } : {}),
  };
}

/** In the admin's order; the rest after, as published. */
export function inOrder<T extends { slug: string }>(courses: readonly T[], order: readonly string[]): T[] {
  const at = new Map(order.map((s, i) => [s, i]));
  return courses.map((c, i) => ({ c, k: at.get(c.slug) ?? order.length + i })).sort((a, b) => a.k - b.k).map((x) => x.c);
}

export interface Viewer {
  admin: boolean;
  email?: string;
  /** The plans open to them: their own and those below it. */
  plans: readonly PaidPlanId[];
  /** The courses they have bought, by slug. */
  bought?: ReadonlySet<string>;
}

/** Whether this member may open the course now. Admins are asked about separately: they open every one. */
export function mayOpen(course: Course, s: CourseSetting | undefined, who: Omit<Viewer, "admin">, now = new Date()): boolean {
  // Paid for: theirs to keep, whatever is set for the course later.
  if (who.bought?.has(course.slug)) return true;
  if (s?.opensAt && now.getTime() < Date.parse(s.opensAt)) return false;
  const access = accessOf(course, s);
  if (access === "everyone") return true;
  if (access === "buy") return !!s?.pricing?.plan && who.plans.includes(s.pricing.plan);
  if (access === "plan") return who.plans.includes(s?.plan ?? "max");
  if (access === "people") return !!who.email && !!s?.people?.includes(who.email.toLowerCase());
  return false;
}

/** For sale now: listed for every member with its price, whether or not they own it. */
export const forSale = (course: Pick<Course, "status">, s: CourseSetting | undefined, now = new Date()): s is CourseSetting & { pricing: CoursePricing } => accessOf(course, s) === "buy" && !!s?.pricing && !(s.opensAt && now.getTime() < Date.parse(s.opensAt));

/** What an admin reads on a course not every member sees; undefined for one open to all. */
export function accessNote(course: Pick<Course, "status">, s: CourseSetting | undefined, planLabel: (p: PaidPlanId) => string, now = new Date()): string | undefined {
  const access = accessOf(course, s);
  if (access === "hidden") return "Hidden, only admins see this";
  const who = access === "buy" && s?.pricing ? `${rupees(priceNow(s.pricing, now).amount)} once` : access === "plan" ? `${planLabel(s?.plan ?? "max")} plan${s?.plan === "pro" ? " and up" : ""}` : access === "people" ? `${s?.people?.length ?? 0} chosen ${s?.people?.length === 1 ? "person" : "people"}` : "";
  const later = s?.opensAt && now.getTime() < Date.parse(s.opensAt) ? `Opens ${new Date(s.opensAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}` : "";
  return [who, later].filter(Boolean).join(" · ") || undefined;
}

export const hasLessons = (c: Pick<Course, "modules">) => lessonsOf(c).length > 0;
