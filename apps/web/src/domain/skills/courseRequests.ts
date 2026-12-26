import { INTERESTS, LEVELS } from "./courseCatalogue";
import { lessonsOf, type Course, type CourseLevel, type InterestId } from "./courses";

/**
 * Asking for a course Skill Up doesn't have (owner, 2026-12-26: "give an option for user to request for a content …
 * while they are filling it up, if there is any matching course already, then give suggestions for that course"): what
 * the form takes, where a request stands, and which courses already cover what is being asked for.
 */
export const GOALS = [
  { id: "job", label: "My current job" },
  { id: "new-job", label: "A new job or a promotion" },
  { id: "exam", label: "A certification or an exam" },
  { id: "studies", label: "My studies" },
  { id: "interest", label: "Personal interest" },
] as const;
export const FORMATS = [
  { id: "video", label: "Short videos" },
  { id: "reading", label: "Lessons to read" },
  { id: "hands-on", label: "Practice and projects" },
] as const;
export type RequestGoal = (typeof GOALS)[number]["id"];
export type RequestFormat = (typeof FORMATS)[number]["id"];

/** Where a request stands, in the words the member sees. */
export const REQUEST_STATUSES = [
  { id: "new", label: "Received" },
  { id: "planned", label: "Planned" },
  { id: "added", label: "Added" },
  { id: "declined", label: "Not planned" },
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number]["id"];

const labelIn = (list: readonly { id: string; label: string }[], id: string | null | undefined) => list.find((x) => x.id === id)?.label;
export const statusLabel = (id: RequestStatus) => labelIn(REQUEST_STATUSES, id) ?? id;

export const TOPIC_MIN = 3;
export const TOPIC_MAX = 120;
export const COVERS_MIN = 10;
export const COVERS_MAX = 2000;
/** Requests one member can have waiting for an answer. */
export const OPEN_MAX = 10;

export interface RequestInput {
  topic: string;
  covers: string;
  field?: InterestId;
  level?: CourseLevel;
  goal?: RequestGoal;
  format?: RequestFormat;
}
export type RequestProblem = { field: "topic" | "covers"; message: string };

/** What was typed, tidied; or what to put right. A choice that isn't on its list is dropped. */
export function readRequest(raw: { [K in keyof RequestInput]?: unknown }): { input: RequestInput } | { problem: RequestProblem } {
  const text = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  const topic = text(raw.topic).replace(/\s+/g, " ");
  const covers = text(raw.covers);
  if (topic.length < TOPIC_MIN) return { problem: { field: "topic", message: "Say what you'd like to learn." } };
  if (topic.length > TOPIC_MAX) return { problem: { field: "topic", message: `Keep it under ${TOPIC_MAX} characters. The details go in the next box.` } };
  if (covers.length < COVERS_MIN) return { problem: { field: "covers", message: "Name a few things the course should teach." } };
  if (covers.length > COVERS_MAX) return { problem: { field: "covers", message: `Keep it under ${COVERS_MAX.toLocaleString("en-IN")} characters.` } };
  const pick = <T extends string>(list: readonly { id: T }[], x: unknown) => list.find((o) => o.id === x)?.id;
  const field = pick(INTERESTS, raw.field);
  const level = pick(LEVELS, raw.level);
  const goal = pick(GOALS, raw.goal);
  const format = pick(FORMATS, raw.format);
  return { input: { topic, covers, ...(field ? { field } : {}), ...(level ? { level } : {}), ...(goal ? { goal } : {}), ...(format ? { format } : {}) } };
}

/** The choices of a request, in words. */
export const requestFacts = (r: Omit<RequestInput, "topic" | "covers">): string[] => [labelIn(INTERESTS, r.field), labelIn(LEVELS, r.level), labelIn(GOALS, r.goal), labelIn(FORMATS, r.format)].filter((x) => x !== undefined);

/** A request as the member who sent it sees it. */
export interface MyRequest extends RequestInput {
  id: string;
  at: string;
  status: RequestStatus;
  /** The course that answers it. */
  course?: string;
}
/** The same for a platform admin: who asked, how many members ask for the same thing, and what already comes close. */
export interface AdminRequest extends MyRequest {
  name: string;
  email: string;
  /** From a Founding member: these come first (WORKS-96). */
  founding: boolean;
  /** Members who asked for this topic, this one included. */
  askedBy: number;
  /** Titles of courses that cover something like it. */
  similar: string[];
}

/** Words that say it is a course, or how it is taught, not what it is about. */
const FILLER = new Set(
  "a an and are as at be by can do for from get how i in into is it its like me my of on or our should so some than that the their them then this to up us use using want we what when with would you your about able all also more new need needs please help work works working basic basics beginner beginners intermediate advanced advance introduction intro introductory fundamental fundamentals foundation foundations essential essentials complete full master mastering masterclass bootcamp crash deep dive level season part course courses class classes lesson lessons tutorial tutorials training train learn learning study teach teaching guide video videos skill skills knowledge understand understanding topic topics scratch zero hero step practical real world hands certification certifications certificate certified exam exams language languages".split(" "),
);
/** Words of many subjects ("Rust programming", "app development"): they count for little beside the word that names it. */
const BROAD = new Set(["programming", "development", "developer", "design", "management", "software", "business", "online", "digital", "making", "marketing", "analysis", "engineering", "app"]);
/** Other ways people type the same thing; both sides are read as the second. */
const SAME: [RegExp, string][] = [
  [/\bmachine learning\b|\bml\b/g, "machinelearning"],
  [/\bdeep learning\b/g, "deeplearning"],
  [/\bartificial intelligence\b/g, "ai"],
  [/\bgenai\b|\bgen ai\b/g, "generative ai"],
  [/\blarge language models?\b|\bllms\b/g, "llm"],
  [/\bretrieval augmented generation\b/g, "rag"],
  [/\bk8s\b/g, "kubernetes"],
  [/\bamazon web services\b/g, "aws"],
  [/\bgoogle cloud( platform)?\b/g, "gcp"],
  [/\bjs\b|\bjava script\b/g, "javascript"],
  [/\bidentity and access management\b|\bidentity access management\b/g, "iam"],
  [/\buser experience\b/g, "ux"],
  [/\buser interface\b/g, "ui"],
  [/\bhuman resources?\b/g, "hr"],
  [/\bsearch engine optimi[sz]ation\b/g, "seo"],
  [/\bcyber security\b/g, "cybersecurity"],
  [/\bpowerbi\b/g, "power bi"],
  [/\bc\+\+/g, "cplusplus"],
  [/\bc#/g, "csharp"],
  [/\b\.net\b|\bdot ?net\b/g, "dotnet"],
];
const plain = (s: string) => ` ${SAME.reduce((t, [from, to]) => t.replace(from, to), s.toLowerCase()).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
/** One form for a word and its plural. */
const stem = (w: string) => (w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && /[^su]s$/.test(w) ? w.slice(0, -1) : w);
const tokens = (s: string) => [...new Set(plain(s).trim().split(" ").filter((w) => w && !FILLER.has(w)).map(stem))];

/** The same request in other words' order, case or plurals: what counts members asking for one thing. */
export const topicKey = (topic: string) => tokens(topic).sort().join(" ") || plain(topic).trim();

export interface SimilarCourse {
  course: Course;
  /** It is about what they typed, not just near it. */
  same: boolean;
}

interface Index {
  course: Course;
  title: Set<string>;
  skills: Set<string>;
  skillNames: string[];
  lessons: Set<string>;
  rest: Set<string>;
}
const indexes = new WeakMap<readonly Course[], { list: Index[]; weight: (t: string) => number }>();
/** Each course's words, worked out once per list: this runs as they type. */
function indexOf(courses: readonly Course[]) {
  const had = indexes.get(courses);
  if (had) return had;
  const list = courses.map((course) => ({
    course,
    title: new Set(tokens(course.title)),
    skills: new Set(course.skills.flatMap(tokens)),
    skillNames: course.skills.map((s) => plain(s)),
    lessons: new Set(lessonsOf(course).flatMap((l) => tokens(l.title))),
    rest: new Set(tokens(`${course.area} ${course.summary}`)),
  }));
  const seen = new Map<string, number>();
  for (const x of list) for (const t of new Set([...x.title, ...x.skills, ...x.lessons, ...x.rest])) seen.set(t, (seen.get(t) ?? 0) + 1);
  // A word few courses use says more about what is wanted than one many do.
  const weight = (t: string) => Math.log(1 + list.length / (1 + (seen.get(t) ?? 0))) * (BROAD.has(t) ? 0.4 : 1);
  const made = { list, weight };
  indexes.set(courses, made);
  return made;
}

const SAME_AT = 0.7;
const NEAR_AT = 0.4;

/**
 * The courses that already cover what is being asked for, closest first: how much of the topic's words, the telling
 * ones counting most, a course's title, skills and lessons hold; then skills named in the details. Nothing when nothing
 * comes close, so a truly new request isn't slowed down.
 */
export function similarCourses(courses: readonly Course[], asked: { topic: string; covers?: string; level?: CourseLevel }, max = 3): SimilarCourse[] {
  const topic = tokens(asked.topic);
  const details = plain(asked.covers ?? "");
  if (!topic.length && !details.trim()) return [];
  const { list, weight } = indexOf(courses);
  const whole = topic.reduce((n, t) => n + weight(t), 0);
  const pairs = topic.slice(1).map((t, i) => ` ${topic[i]} ${t} `);
  const found = list
    .map((x, i) => {
      const held = topic.reduce((n, t) => n + weight(t) * (x.title.has(t) || x.skills.has(t) ? 1 : x.lessons.has(t) ? 0.6 : x.rest.has(t) ? 0.5 : 0), 0);
      const fit = whole ? held / whole : 0;
      const named = x.skillNames.filter((s) => s.trim().length > 2 && details.includes(s)).length;
      if (fit < NEAR_AT && named < 2) return null;
      const title = ` ${[...x.title].join(" ")} `;
      const inTitle = topic.some((t) => x.title.has(t));
      const score = fit * 10 + Math.min(named, 3) + (inTitle ? 1 : 0) + (pairs.some((p) => title.includes(p)) ? 3 : 0) + (asked.level === x.course.level ? 0.5 : 0);
      return { course: x.course, same: fit >= SAME_AT, inTitle, score, i };
    })
    .filter((x) => x !== null);
  const any = found.some((x) => x.same);
  return found
    .filter((x) => x.same || x.inTitle || !any)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map(({ course, same }) => ({ course, same }));
}
