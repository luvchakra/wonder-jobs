import { courseFor, courseMinutes, courseProgress, lessonsOf, type Course, type CourseLesson, type CourseLevel, type InterestId } from "./courses";
import type { RelatedCommunity } from "@/domain/network/topics";

/**
 * Finding a course in Skill Up (owner, 2026-12-23: "users can basically choose based on their work experience and
 * interest … very Udemy style and easy to search"): the search, the filters, and which courses suit a member and why.
 * Everything is worked out from the courses themselves and what the member said; nothing is scored by others.
 */
export const INTERESTS: { id: InterestId; label: string; /** Words in a headline, role or skill that show this interest. */ words: string[] }[] = [
  { id: "ai", label: "AI and automation", words: ["ai", "artificial intelligence", "machine learning", "automation", "llm", "genai", "generative ai"] },
  { id: "cybersecurity", label: "Cybersecurity", words: ["security", "cybersecurity", "soc", "siem", "infosec", "vulnerability", "incident response"] },
  { id: "identity", label: "Identity and access", words: ["iam", "iga", "pam", "identity", "access management", "saviynt", "sailpoint", "okta", "cyberark", "active directory"] },
  { id: "cloud", label: "Cloud", words: ["cloud", "aws", "azure", "gcp", "kubernetes", "devops"] },
  { id: "development", label: "Software development", words: ["developer", "software", "engineer", "java", "python", "javascript", "typescript", "react", "backend", "frontend", "full stack"] },
  { id: "privacy", label: "Privacy and compliance", words: ["privacy", "compliance", "audit", "risk", "governance", "grc", "gdpr", "dpdp", "legal"] },
  { id: "marketing", label: "Marketing", words: ["marketing", "brand", "seo", "content", "social media", "campaign"] },
  { id: "hr", label: "HR and recruitment", words: ["hr", "human resources", "recruiter", "recruitment", "recruiting", "talent acquisition", "people operations"] },
  { id: "finance", label: "Finance", words: ["finance", "accounting", "accountant", "accounts", "financial", "fp&a", "chartered accountant", "insurance", "reinsurance", "underwriter", "underwriting", "actuary", "actuarial", "banking", "investment", "stock market", "equity research", "valuation", "financial modelling", "financial modeling", "personal finance", "wealth management", "taxation", "bookkeeping"] },
  { id: "sales", label: "Sales", words: ["sales", "business development", "account executive", "account manager"] },
  { id: "data", label: "Data and analysis", words: ["data", "sql", "analytics", "analyst", "analysis", "excel", "spreadsheet", "power bi", "tableau", "reporting"] },
  { id: "support", label: "Customer support", words: ["customer support", "customer service", "help desk", "service desk", "customer success"] },
  { id: "quantum", label: "Quantum computing", words: ["quantum", "qubit", "qubits", "qiskit", "pennylane"] },
  { id: "management", label: "Management and leadership", words: ["team lead", "team leader", "people manager", "leadership", "project management", "product management", "project manager", "program manager", "scrum", "agile", "product manager", "product owner"] },
  { id: "communication", label: "Communication", words: ["communication", "writing", "presentation", "public speaking", "negotiation", "interview", "english"] },
  { id: "sap", label: "SAP and ERP", words: ["sap", "erp", "s/4hana", "s4hana", "abap", "fico"] },
  { id: "design", label: "UX and product design", words: ["ux", "ui/ux", "ui ux", "ux/ui", "user experience", "ui design", "ui designer", "ux designer", "product design", "product designer", "interaction design", "interaction designer", "user research", "ux researcher", "usability", "accessibility"] },
  { id: "operations", label: "Business operations", words: ["operations", "process", "admin", "project management", "business analyst"] },
];
const INTEREST = new Map(INTERESTS.map((i) => [i.id, i]));
export const interestLabel = (id: InterestId) => INTEREST.get(id)?.label ?? id;

export const LEVELS: { id: CourseLevel; label: string }[] = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];
export const levelLabel = (id: CourseLevel) => LEVELS.find((l) => l.id === id)?.label ?? id;

export type Experience = "starting" | "experienced" | "senior";
export const EXPERIENCE: { id: Experience; label: string; hint: string; /** Best level first. */ levels: CourseLevel[] }[] = [
  { id: "starting", label: "Starting out", hint: "0–2 years", levels: ["beginner"] },
  { id: "experienced", label: "Experienced", hint: "3–7 years", levels: ["intermediate", "beginner"] },
  { id: "senior", label: "Senior", hint: "8+ years", levels: ["advanced", "intermediate"] },
];

export interface CoursePrefs {
  experience?: Experience;
  interests: InterestId[];
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9&]+/g, " ").trim()} `;

/** What a member's Career Profile already says, for the choices they haven't made: whole words only, and nothing when it says nothing. */
export function prefsFromProfile(p: { yearsExperience: number; headline: string; careerGoal: string; skills: { name: string }[]; growthAreas: string[] }): CoursePrefs {
  const text = words([p.headline, p.careerGoal, ...p.growthAreas, ...p.skills.map((s) => s.name)].join(" | "));
  const interests = INTERESTS.filter((i) => i.words.some((w) => text.includes(words(w)))).map((i) => i.id);
  const y = p.yearsExperience;
  return { ...(y > 0 ? { experience: y < 3 ? ("starting" as const) : y < 8 ? ("experienced" as const) : ("senior" as const) } : {}), interests };
}

export interface CourseHit {
  course: Course;
  /** The lessons the words were found in, when the course's own title, topic or skills don't say it. */
  lessons: CourseLesson[];
}

/** Courses whose title, topic, skills or lessons hold every word typed, best match first; every course, in order, for no words. */
export function searchCourses(courses: readonly Course[], query: string): CourseHit[] {
  const terms = words(query).trim().split(" ").filter(Boolean);
  if (!terms.length) return courses.map((course) => ({ course, lessons: [] }));
  const starts = (text: string, t: string) => words(text).includes(` ${t}`);
  return courses
    .map((course, i) => {
      const fields: [string, number][] = [
        [course.title, 8],
        [course.skills.join(" | "), 5],
        [[course.area, ...course.interests.map(interestLabel), levelLabel(course.level)].join(" | "), 3],
        [course.summary, 2],
      ];
      const lessons = lessonsOf(course);
      const text = lessons.map((l) => `${l.title} | ${l.goal}`);
      let score = 0;
      let own = true;
      for (const t of terms) {
        const best = Math.max(0, ...fields.map(([f, w]) => (starts(f, t) ? w : 0)));
        if (!best) own = false;
        const inLesson = text.some((x) => starts(x, t));
        if (!best && !inLesson) return null;
        score += best || 1;
      }
      const found = own ? [] : lessons.filter((_, k) => terms.some((t) => starts(text[k], t))).slice(0, 2);
      return { course, lessons: found, score, i };
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ course, lessons }) => ({ course, lessons }));
}

export interface Suggestion {
  course: Course;
  /** Why it's suggested, in the member's terms. */
  why: string;
}

/**
 * The courses that suit a member: those teaching a skill their jobs ask for, then those in their interests, best at
 * their level. A course already started or finished, or one in `skip`, isn't suggested again, nor one that shares nothing with them.
 */
export function suggestCourses(courses: readonly Course[], o: { prefs: CoursePrefs; gaps: readonly string[]; watched: readonly string[]; skip?: readonly string[]; max?: number }): Suggestion[] {
  const levels = EXPERIENCE.find((e) => e.id === o.prefs.experience)?.levels;
  return courses
    .map((course, i) => {
      if (courseProgress(course, o.watched).watched || o.skip?.includes(course.slug)) return null;
      const gap = o.gaps.find((g) => courseFor([course], g));
      const at = course.interests.findIndex((x) => o.prefs.interests.includes(x));
      if (!gap && at < 0) return null;
      const fit = levels ? levels.indexOf(course.level) : -1;
      const score = (gap ? 8 : 0) + (at < 0 ? 0 : 4 - Math.min(at, 2)) + (fit === 0 ? 3 : fit === 1 ? 2 : 0);
      const why = gap ? `Your jobs ask for ${gap}` : `Your interest: ${interestLabel(course.interests[at])}`;
      return { course, why, score, i };
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, o.max ?? 8)
    .map(({ course, why }) => ({ course, why }));
}

/** The interests at least one of these courses serves, in the catalogue's order, each with how many. */
export function topicsOf(courses: readonly Course[]): { id: InterestId; label: string; count: number }[] {
  return INTERESTS.map((i) => ({ id: i.id, label: i.label, count: courses.filter((c) => c.interests.includes(i.id)).length })).filter((t) => t.count > 0);
}

export const courseFacts = (c: Course) => `${lessonsOf(c).length} lessons · ${courseMinutes(c)} min`;

/** A course as Find needs it: enough to match it to a search and show it in one line, without its lessons. */
export interface CourseBrief extends Pick<Course, "slug" | "title" | "area" | "interests" | "skills" | "plainCover" | "charged" | "offer"> {
  lessons: number;
  minutes: number;
}
export const courseBrief = (c: Course): CourseBrief => ({ slug: c.slug, title: c.title, area: c.area, interests: c.interests, skills: c.skills, ...(c.plainCover ? { plainCover: true as const } : {}), ...(c.charged ? { charged: true as const } : {}), ...(c.locked && c.offer ? { offer: c.offer } : {}), lessons: lessonsOf(c).length, minutes: courseMinutes(c) });

/** Interest words that also mean other work ("civil engineer", "security guard"): alone they count only when the listings found ask for that field's skills. */
const LOOSE = new Set(["engineer", "security", "process", "admin", "operations", "risk", "content", "brand", "legal", "audit", "talent acquisition", "identity", "accounts"]);

/** The fields typed words name; not `sure` when only a loose word says so. */
export function fieldsIn(query: string): { id: InterestId; sure: boolean }[] {
  const text = words(query);
  return INTERESTS.flatMap((i) => {
    const said = i.words.filter((w) => text.includes(words(w)));
    return said.length ? [{ id: i.id, sure: said.some((w) => !LOOSE.has(w)) }] : [];
  });
}

/**
 * Courses that go with a search on Find: those teaching a skill the words name, those in the words' field, and those
 * teaching a skill at least two of the listings found ask for, or in a field a quarter of them name (never fewer than
 * two). `asked` is given only with a count. None
 * when nothing fits: a search for a sofa suggests no course.
 */
export function coursesForSearch(courses: readonly CourseBrief[], o: { query: string; /** What each listing found asks for. */ skills?: readonly (readonly string[])[]; /** Their titles, for the fields they are in. */ titles?: readonly string[]; skip?: readonly string[]; max?: number }): { course: CourseBrief; asked?: { skill: string; listings: number } }[] {
  const text = words(o.query);
  const listings = (o.skills ?? []).map((s) => new Set(s.map(words)));
  const count = (skill: string) => {
    const s = words(skill);
    return listings.reduce((n, l) => n + (l.has(s) ? 1 : 0), 0);
  };
  const asked = new Map(
    courses.map((c) => {
      const best = c.skills.map((skill) => ({ skill, listings: count(skill) })).sort((a, b) => b.listings - a.listings)[0];
      return [c.slug, best && best.listings >= 2 ? best : undefined] as const;
    }),
  );
  const said = fieldsIn(o.query);
  const fields = said.filter((f) => f.sure || courses.some((c) => c.interests.includes(f.id) && asked.get(c.slug))).map((f) => f.id);
  const total = o.titles?.length ?? 0;
  const seen = new Map<InterestId, number>();
  o.titles?.forEach((t, i) => fieldsIn([t, ...(o.skills?.[i] ?? [])].join(" | ")).forEach((f) => f.sure && seen.set(f.id, (seen.get(f.id) ?? 0) + 1)));
  /** How much of the list is in a field, 0 to 1; 0 when too little is to say so. */
  const share = (id: InterestId) => ((seen.get(id) ?? 0) >= Math.max(2, total / 4) ? seen.get(id)! / total : 0);
  return courses
    .map((course, i) => {
      if (o.skip?.includes(course.slug)) return null;
      const named = course.skills.some((s) => text.includes(words(s)));
      const at = course.interests.findIndex((x) => fields.includes(x));
      const a = asked.get(course.slug);
      const listed = Math.max(0, ...course.interests.map(share));
      if (!named && at < 0 && !a && !listed) return null;
      const score = (named ? 10 : 0) + (at < 0 ? 0 : 4 - Math.min(at, 2)) + (a ? 2 + (6 * a.listings) / listings.length : 0) + 2 * listed;
      return { course, asked: a, score, i };
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, o.max ?? 3)
    .map(({ course, asked: a }) => (a ? { course, asked: a } : { course }));
}

/**
 * The courses Find's row shows without a model: with words searched, only those that go with the search, never one that
 * merely fits the member; with none, those on what the place is about, else those in the member's interests, else the
 * catalogue's first.
 */
export function coursesForFind(courses: readonly CourseBrief[], o: Parameters<typeof coursesForSearch>[1] & { /** What this kind of listing is about, when the search says nothing. */ about?: string; interests?: readonly InterestId[] }): ReturnType<typeof coursesForSearch> {
  const fit = coursesForSearch(courses, o);
  if (fit.length || o.query.trim()) return fit;
  const near = o.about ? coursesForSearch(courses, { query: o.about, skip: o.skip, max: o.max }) : [];
  if (near.length) return near;
  const open = courses.filter((c) => !o.skip?.includes(c.slug));
  const mine = open.filter((c) => c.interests.some((i) => o.interests?.includes(i)));
  return (mine.length ? mine : open).slice(0, o.max ?? 3).map((course) => ({ course }));
}

/** What a model picked for a search on Find (`server/skillup/suggest.ts`): ids of courses this member is shown, best first, and a community. */
export interface FindPicks {
  courses: string[];
  community?: RelatedCommunity;
}

/**
 * The model's picks as Find's row shows them: only courses still listed and not to skip, with the count of listings that
 * ask for what they teach. When it says none fits, none shows: nothing is put in their place.
 */
export function coursesPicked(courses: readonly CourseBrief[], slugs: readonly string[], o: Parameters<typeof coursesForSearch>[1]): ReturnType<typeof coursesForSearch> {
  const counted = new Map(coursesForSearch(courses, { ...o, max: courses.length }).map((x) => [x.course.slug, x]));
  const picked = slugs.flatMap((slug) => {
    const course = o.skip?.includes(slug) ? undefined : courses.find((c) => c.slug === slug);
    return course ? [counted.get(slug) ?? { course }] : [];
  });
  return picked.slice(0, o.max ?? 3);
}
