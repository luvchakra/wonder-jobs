import { courseFor, courseMinutes, courseProgress, lessonsOf, type Course, type CourseLesson, type CourseLevel, type InterestId } from "./courses";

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
  { id: "finance", label: "Finance", words: ["finance", "accounting", "accountant", "accounts", "financial", "fp&a", "chartered accountant"] },
  { id: "sales", label: "Sales", words: ["sales", "business development", "account executive", "account manager"] },
  { id: "data", label: "Data and analysis", words: ["data", "sql", "analytics", "analyst", "analysis", "excel", "spreadsheet", "power bi", "tableau", "reporting"] },
  { id: "support", label: "Customer support", words: ["customer support", "customer service", "help desk", "service desk", "customer success"] },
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
 * their level. A course already started or finished isn't suggested again, nor one that shares nothing with them.
 */
export function suggestCourses(courses: readonly Course[], o: { prefs: CoursePrefs; gaps: readonly string[]; watched: readonly string[]; max?: number }): Suggestion[] {
  const levels = EXPERIENCE.find((e) => e.id === o.prefs.experience)?.levels;
  return courses
    .map((course, i) => {
      if (courseProgress(course, o.watched).watched) return null;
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

/** Started, then finished: what the member has been watching. */
export function myCourses(courses: readonly Course[], watched: readonly string[]): { going: Course[]; done: Course[] } {
  const p = courses.map((c) => ({ c, p: courseProgress(c, watched) }));
  return { going: p.filter((x) => x.p.watched && x.p.next).map((x) => x.c), done: p.filter((x) => !x.p.next).map((x) => x.c) };
}

export const courseFacts = (c: Course) => `${lessonsOf(c).length} lessons · ${courseMinutes(c)} min`;
