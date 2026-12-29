import { interestLabel, levelLabel } from "./courseCatalogue";
import { lessonsOf, type Course, type CourseLesson } from "./courses";

/**
 * Skill Up's search (owner, 2026-12-29: "I can't find the video even if I search with the full name. Can you improve the
 * search algorithm of the skill up module?"). It runs in the browser over the courses already loaded, as the words are
 * typed. A lesson is a result of its own, and leads when its title says what was typed better than any course does.
 *
 * Words are matched as they are, then in another form (plural, "-ing", British or American), as the start of a longer
 * word, and, only for a word no course uses, as a typing mistake. Rare words count most, and "the" and "how" hardly at all.
 */
export interface LessonHit {
  course: Course;
  lesson: CourseLesson;
}
export interface CourseHit {
  course: Course;
  /** The lessons the words were found in, when the course's own title, subject and skills don't say it. */
  lessons: CourseLesson[];
}
export interface SkillUpHits {
  lessons: LessonHit[];
  courses: CourseHit[];
  /** A lesson fits the words better than any course: lessons come first. */
  lessonsLead: boolean;
  /** Nothing has every word: these are only the closest. */
  closest: boolean;
}

/** Words that say little about what is looked for, "video" and "course" among them: they only settle ties. */
const LITTLE = new Set("a an and are as at be by can course courses do does for from how i in into is it its lesson lessons me my of on or our so that the their them then this to tutorial tutorials us video videos was we what when where which who why will with you your".split(" "));
/** Words a course's name ends in, which don't make it a longer name than what was typed ("Power BI Basics" for "power bi"). */
const ENDINGS = new Set(["basics", "foundations", "fundamentals", "introduction", "season", "1", "2", "3"]);
const letters = (w: string) => [...w].sort().join("");
/** The same small words with two letters swapped ("teh", "waht"). */
const SWAPPED = new Set([...LITTLE].filter((w) => w.length > 2).map(letters));
/** Short forms and what they stand for: either finds the other. */
const SHORT: [string, string][] = [
  ["ai", "artificial intelligence"],
  ["iam", "identity and access management"],
  ["iga", "identity governance and administration"],
  ["pam", "privileged access management"],
  ["sso", "single sign on"],
  ["mfa", "multi factor authentication"],
  ["2fa", "multi factor authentication"],
  ["rbac", "role based access control"],
  ["ux", "user experience"],
  ["ui", "user interface"],
  ["ml", "machine learning"],
  ["genai", "generative ai"],
  ["llm", "large language model"],
  ["rag", "retrieval augmented generation"],
  ["mcp", "model context protocol"],
  ["soc", "security operations"],
  ["k8s", "kubernetes"],
  ["js", "javascript"],
  ["aws", "amazon web services"],
  ["gcp", "google cloud"],
  ["iac", "infrastructure as code"],
  ["sre", "site reliability engineering"],
  ["seo", "search engine optimization"],
  ["ppc", "online advertising"],
  ["pm", "project management"],
  ["ba", "business analysis"],
  ["dsa", "data structures and algorithms"],
  ["bi", "business intelligence"],
  ["dcf", "discounted cash flow"],
  ["hr", "human resources"],
];

/** The words of a text: accents and apostrophes dropped, "1.1" kept whole, "C++" and "C#" given names. */
export const wordsOf = (s: string): string[] =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’`]/g, "")
    .replace(/\bc\+\+/g, "cplusplus")
    .replace(/\bc#/g, "csharp")
    .replace(/&/g, " and ")
    .match(/\d+(?:\.\d+)+|[\p{L}\p{N}]+/gu) ?? [];

/** One spelling for a word's plural and its British and American forms. */
function plain(w: string): string {
  if (w.length < 4 || /\d/.test(w)) return w;
  let s = /ies$/.test(w) && w.length > 4 ? `${w.slice(0, -3)}y` : /(ss|us|is)$/.test(w) ? w : /(x|ch|sh|ss)es$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, "");
  if (s.length > 4) s = s.replace(/is(e|ed|er|ing|ation)$/, "iz$1").replace(/ll(ing|ed|er)$/, "l$1").replace(/our$/, "or").replace(/amme$/, "am");
  return s;
}
/** What a word's forms share: "test" for "testing" and "tested". Undefined when too little is left. */
function root(w: string): string | undefined {
  const p = plain(w);
  const s = (/.{4}ion$/.test(p) ? p.slice(0, -3) : p.replace(/(ing|ed|er|e)$/, "")).replace(/([^aeiou])\1$/, "$1");
  return s.length > 2 ? s : undefined;
}

/** Whether two words are within `max` typing mistakes: a letter added, missing, wrong, or swapped with its neighbour. */
function near(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    if (Math.min(...next) > max) return false;
    before = row;
    row = next;
  }
  return row[b.length] <= max;
}

interface Field {
  words: string[];
  /** How much a word found here says, up to 1. */
  counts: number;
  /** A name in its own right: the more of it the search says, the better it fits. */
  name?: true;
  /** Counts as said by the title: a lesson's number. */
  title?: true;
}
interface Doc {
  course: Course;
  lesson?: CourseLesson;
  fields: Field[];
}
interface Word {
  word: string;
  plain: string;
  root?: string;
  /** Where it is, as places in `docs`. */
  at: number[];
}
interface Index {
  docs: Doc[];
  vocabulary: Map<string, Word>;
  /** Two words side by side somewhere, joined ("powerbi"): each with the two. */
  pairs: Map<string, [string, string]>;
}

function indexOf(courses: readonly Course[]): Index {
  const docs = courses.flatMap((course): Doc[] => {
    const lessons = lessonsOf(course);
    const title = wordsOf(course.title);
    const skills = course.skills.map((s): Field => ({ words: wordsOf(s), counts: 0.9, name: true }));
    return [
      { course, fields: [{ words: title, counts: 1, name: true }, ...skills, ...[course.area, ...course.interests.map(interestLabel), levelLabel(course.level)].map((l): Field => ({ words: wordsOf(l), counts: 0.65, name: true })), { words: wordsOf(course.summary), counts: 0.5 }] },
      ...lessons.map((lesson): Doc => ({ course, lesson, fields: [{ words: wordsOf(lesson.title), counts: 1, name: true }, { words: [lesson.id], counts: 0.8, title: true }, { words: title, counts: 0.6 }, { words: skills.flatMap((s) => s.words), counts: 0.45 }, { words: wordsOf(lesson.goal), counts: 0.4 }] })),
    ];
  });
  const vocabulary = new Map<string, Word>();
  docs.forEach((d, i) => {
    for (const word of new Set(d.fields.flatMap((f) => f.words))) {
      const had = vocabulary.get(word);
      if (had) had.at.push(i);
      else vocabulary.set(word, { word, plain: plain(word), root: root(word), at: [i] });
    }
  });
  const pairs = new Map<string, [string, string]>();
  for (const d of docs) for (const f of d.fields) f.words.forEach((w, i) => i && pairs.set(f.words[i - 1] + w, [f.words[i - 1], w]));
  return { docs, vocabulary, pairs };
}
const kept = new WeakMap<readonly Course[], Index>();
const indexed = (courses: readonly Course[]) => {
  const had = kept.get(courses);
  if (had) return had;
  const made = indexOf(courses);
  kept.set(courses, made);
  return made;
};

/** How well each word the courses use answers one typed word, 0 to 1; words that don't are left out. `last`: it may be half typed. */
function matches(term: string, vocabulary: Index["vocabulary"], last: boolean): Map<string, number> {
  const found = new Map<string, number>();
  const [p, r] = [plain(term), root(term)];
  const words = [...vocabulary.keys()];
  for (const { word: w, plain: wp, root: wr } of vocabulary.values()) {
    const q =
      w === term ? 1
      : wp === p ? 0.98
      : r && wr === r ? 0.88
      : w.startsWith(term) && (last || term.length > 2) && !/\d$/.test(term) ? 0.55 + (0.3 * term.length) / w.length
      : 0;
    if (q) found.set(w, q);
  }
  if (term.length < 4 || /\d/.test(term) || vocabulary.has(term) || [...found.values()].some((q) => q > 0.9)) return found;
  // "negotiate" and "negotiator": they part only at the end.
  if (!found.size)
    for (const w of words) {
      const short = Math.min(term.length, w.length);
      if (short > 6 && w.startsWith(term.slice(0, Math.max(6, short - 2)))) found.set(w, 0.7);
    }
  // A mistake is hardly ever in the first letter. Where the letters also begin or end another word, it counts less.
  const alike = words.filter((w) => w[0] === term[0] || (w[0] === term[1] && w[1] === term[0]));
  const one = found.size ? 0.5 : 0.6;
  for (const w of alike) if (w.length > 3 && !found.has(w) && near(term, w, 1)) found.set(w, one);
  if (!found.size && term.length > 7) for (const w of alike) if (near(term, w, 2)) found.set(w, 0.5);
  if (!found.size && last && term.length > 4) for (const w of alike) if (w.length > term.length && near(term, w.slice(0, term.length), 1)) found.set(w, 0.45);
  return found;
}

/** The typed words, and other ways to say the same: a short form written out or the other way round, two words joined, one split. */
function waysToSay(typed: string[], { vocabulary, pairs }: Index): string[][] {
  const ways = [typed];
  const add = (at: number, count: number, by: string[]) => ways.push([...typed.slice(0, at), ...by, ...typed.slice(at + count)]);
  const known = (w: string) => vocabulary.has(w) || vocabulary.has(plain(w)) || vocabulary.has(`${w}s`);
  typed.forEach((w, i) => {
    const pair = known(w) ? undefined : (pairs.get(w) ?? pairs.get(`${w}s`));
    if (pair) add(i, 1, pair);
    if (i + 1 < typed.length && known(w + typed[i + 1])) add(i, 2, [w + typed[i + 1]]);
    for (const [short, long] of SHORT) {
      const full = wordsOf(long);
      if (w === short) add(i, 1, full);
      if (full.every((f, k) => typed[i + k] && plain(typed[i + k]) === plain(f))) add(i, full.length, [short]);
    }
  });
  return ways;
}

interface Scored {
  doc: Doc;
  score: number;
  /** Every word that says something was found. */
  whole: boolean;
  /** How much of what was typed was found, 0 to 1, each word by how rare it is. */
  share: number;
  /** Of what was typed, how much the title itself says, 0 to 1. */
  titled: number;
}

function scoreAll(typed: string[], { docs, vocabulary }: Index, half: boolean): Scored[] {
  // Only small words ("how to"): then they are what is looked for.
  const little = (w: string) => LITTLE.has(w) || (w.length > 2 && !vocabulary.has(w) && SWAPPED.has(letters(w)));
  const only = typed.every(little);
  const terms = typed.map((w, i) => {
    const found = matches(w, vocabulary, half && i === typed.length - 1);
    const says = only || !little(w);
    const sure = new Set([...found].flatMap(([v, q]) => (q >= 0.6 ? vocabulary.get(v)!.at : [])));
    return { found, says, weight: (says ? 1 : 0.04) * Math.log(1 + docs.length / Math.max(sure.size, 1)) };
  });
  const total = terms.reduce((n, t) => n + t.weight, 0);
  const saying = terms.filter((t) => t.says);
  const phrase = typed.map(plain).join(" ");
  const best = (t: (typeof terms)[number], f: Field) => f.words.reduce((q, w) => Math.max(q, t.found.get(w) ?? 0), 0);
  const having = new Set(saying.flatMap((t) => [...t.found.keys()].flatMap((v) => vocabulary.get(v)!.at)));
  return [...having].flatMap((at) => {
    const doc = docs[at];
    let score = 0;
    let share = 0;
    let missing = 0;
    let titled = 0;
    for (const t of terms) {
      let top = 0;
      let any = 0;
      let title = 0;
      doc.fields.forEach((f, i) => {
        const q = best(t, f);
        if (!i || f.title) title = Math.max(title, q);
        top = Math.max(top, q * f.counts);
        any = Math.max(any, q);
      });
      titled += t.weight * title;
      score += t.weight * top;
      share += any ? t.weight : 0;
      if (t.says && !any) missing++;
    }
    // How much of the title, or of a skill's name, the typed words say: a close name beats a long one that only holds them.
    const close = Math.max(
      ...doc.fields.map((f) => {
        if (!f.name || !f.words.length) return 0;
        const of = f.words.map((w) => ({ weight: LITTLE.has(w) || ENDINGS.has(w) ? 0.1 : 1, said: Math.max(0, ...terms.map((t) => t.found.get(w) ?? 0)) }));
        return (f.counts * of.reduce((n, w) => n + w.weight * w.said, 0)) / of.reduce((n, w) => n + w.weight, 0);
      }),
    );
    const title = doc.fields[0].words.map(plain).join(" ");
    const said = title === phrase ? 0.06 : ` ${title} `.includes(` ${phrase} `) ? 0.03 : title.startsWith(phrase) ? 0.02 : 0;
    return [{ doc, score: (score / total) * (0.7 + 0.3 * close) + said, whole: missing <= (saying.length > 3 ? Math.floor(saying.length / 4) : 0), share: share / total, titled: titled / total }];
  });
}

/** Lessons and courses that hold what was typed, best first; every course, in order, for no words. `keep` narrows them to a topic or a level. */
export function searchSkillUp(courses: readonly Course[], query: string, keep: (c: Course) => boolean = () => true): SkillUpHits {
  const typed = wordsOf(query);
  if (!typed.length) return { lessons: [], courses: courses.filter(keep).map((course) => ({ course, lessons: [] })), lessonsLead: false, closest: false };
  const index = indexed(courses);
  const place = new Map(index.docs.map((d, i) => [d, i]));
  const found = new Map<Doc, Scored>();
  waysToSay(typed, index).forEach((way, i) => {
    for (const s of scoreAll(way, index, !/\s$/.test(query))) {
      if (!keep(s.doc.course)) continue;
      // Said as typed wins a tie.
      const it = i ? { ...s, score: s.score * 0.97 } : s;
      const had = found.get(s.doc);
      if (!had || (it.whole && !had.whole) || (it.whole === had.whole && it.score > had.score)) found.set(s.doc, it);
    }
  });
  const order = (a: Scored, b: Scored) => b.score - a.score || place.get(a.doc)! - place.get(b.doc)!;
  const all = [...found.values()].sort(order);

  // A course also answers with one lesson that has the words its own title and skills lack.
  const within = new Map<Course, Scored[]>();
  for (const s of all) if (s.doc.lesson && s.whole) within.set(s.doc.course, [...(within.get(s.doc.course) ?? []), s]);
  const own = new Map(all.filter((s) => !s.doc.lesson && s.whole).map((s) => [s.doc.course, s]));
  const ranked = [...new Set([...own.keys(), ...within.keys()])]
    .map((course) => {
      const inside = within.get(course) ?? [];
      const score = Math.max(own.get(course)?.score ?? 0, (inside[0]?.score ?? 0) * 0.6);
      return { course, score, lessons: own.has(course) ? [] : inside.slice(0, 2).map((s) => s.doc.lesson!) };
    })
    .sort((a, b) => b.score - a.score || courses.indexOf(a.course) - courses.indexOf(b.course));
  // A lesson is a result of its own when its title says it, not only its course's.
  const lessons = all.filter((s) => s.doc.lesson && s.whole && s.titled >= 0.5);
  const [topLesson, topCourse] = [lessons[0]?.score ?? 0, own.size ? ranked[0].score : 0];
  const top = Math.max(topLesson, ranked[0]?.score ?? 0);
  if (top) {
    const enough = (s: { score: number }) => s.score >= top * 0.5;
    return {
      lessons: lessons.filter((s) => s.score >= Math.max(top * 0.5, topLesson * 0.7)).map((s) => ({ course: s.doc.course, lesson: s.doc.lesson! })),
      courses: ranked.filter(enough).map(({ course, lessons }) => ({ course, lessons })),
      // A word that only names a subject opens on its courses.
      lessonsLead: topLesson > topCourse + 0.05,
      closest: false,
    };
  }
  // Nothing has every word: the few that have most of what was typed, or nothing at all.
  const close = all.filter((s) => s.share >= 0.4);
  const nearest = close.filter((s) => s.score >= close[0].score * 0.8);
  const some = nearest.filter((s) => s.doc.lesson && s.titled >= 0.4).slice(0, 3);
  const others = nearest.filter((s) => !s.doc.lesson).slice(0, 3);
  return { lessons: some.map((s) => ({ course: s.doc.course, lesson: s.doc.lesson! })), courses: others.map((s) => ({ course: s.doc.course, lessons: [] })), lessonsLead: !!some.length && (!others.length || some[0].score > others[0].score), closest: some.length + others.length > 0 };
}

/** Only the courses of `searchSkillUp`, for a list of courses. */
export function searchCourses(courses: readonly Course[], query: string): CourseHit[] {
  const hits = searchSkillUp(courses, query);
  return hits.closest ? [] : hits.courses;
}
