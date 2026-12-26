import type { Course } from "./courses";

/**
 * What a course has besides its lessons (owner, 2026-12-23: "course resources to download, assignments, learning aids,
 * quizzes and certification assessment exam"): module quizzes, a final assessment, a certification exam, one assignment
 * per module, key terms, a one-page summary and files to keep. The whole pack, with its answers, stays on the server
 * (server/skillup/study.ts); the browser only ever gets the shapes under "What the browser gets".
 */
export type QuestionType = "single" | "multi" | "truefalse" | "match" | "order" | "fill";
export const QUESTION_TYPES: { id: QuestionType; label: string; how: string }[] = [
  { id: "single", label: "Single choice", how: "Choose one answer." },
  { id: "multi", label: "Multiple choice", how: "Choose every right answer." },
  { id: "truefalse", label: "True or false", how: "Choose true or false." },
  { id: "match", label: "Matching", how: "Choose the match for each item." },
  { id: "order", label: "Put in order", how: "Move the steps into the right order." },
  { id: "fill", label: "Type the answer", how: "Type a number or a word or two." },
];
export const howTo = (t: QuestionType) => QUESTION_TYPES.find((x) => x.id === t)?.how ?? "";

export interface StudyQuestion {
  id: string;
  /** The lesson that teaches it: "1.2". */
  lesson: string;
  type: QuestionType;
  q: string;
  /** What to choose from; for matching, the right-hand sides; for ordering, the steps; none for a typed answer. */
  options: string[];
  /** Matching: the left-hand sides. */
  left?: string[];
  /** Places in `options`: the right one or ones; for matching, one per left-hand side; for ordering, the right sequence. */
  answer: number[];
  /** A typed answer's accepted forms, the main one first. */
  accept?: string[];
  why: string;
}
/** A learner's answer: places in the options as shown, or what they typed. */
export type Response = number[] | string;
export interface StudyAssignment {
  module: number;
  title: string;
  minutes: number;
  brief: string;
  steps: string[];
  /** What a good answer has: the learner ticks these against their own. */
  checks: string[];
  /** The model answer, shown once theirs is saved. */
  model: string[];
}
export interface StudyFile {
  /** Its name in the course's folder: "workbook.pdf". */
  name: string;
  title: string;
  about: string;
  bytes: number;
}
export interface StudySheet {
  title: string;
  lines: string[];
}
export interface StudyPack {
  version: 1;
  /** By module number. */
  quizzes: Record<string, StudyQuestion[]>;
  assessment: StudyQuestion[];
  /** More than one exam's worth: each try draws its own. */
  exam: StudyQuestion[];
  terms: [term: string, meaning: string][];
  assignments: StudyAssignment[];
  sheet: StudySheet[];
  files: StudyFile[];
}

/** The key terms as cards to print. The course's own flashcards show the same ones, made from the same list. */
export const PRINTED_CARDS = "flashcards.pdf";
/** The course has its flashcards on the page, so the printed ones aren't offered (owner, 2026-12-25: "only digital in nature, no need to give it as a downloadable resource"). */
export const hidesPrintedCards = (pack: Pick<StudyPack, "terms" | "files">) => pack.terms.length > 0 && pack.files.some((f) => f.name === PRINTED_CARDS);
/** The files a member may download. Printed flashcards stay in storage; "all of them in one" is that much smaller. */
export function downloadsOf(pack: Pick<StudyPack, "terms" | "files">): StudyFile[] {
  if (!hidesPrintedCards(pack)) return pack.files;
  const cards = pack.files.find((f) => f.name === PRINTED_CARDS)!;
  return pack.files.filter((f) => f !== cards).map((f) => (f.name.endsWith(".zip") ? { ...f, bytes: Math.max(0, f.bytes - cards.bytes) } : f));
}

/** "quiz-1" (a module's), "assessment" or "exam". */
export type TestId = `quiz-${number}` | "assessment" | "exam";
export const isTestId = (s: unknown): s is TestId => typeof s === "string" && /^(quiz-\d|assessment|exam)$/.test(s);

/** The rules a platform admin sets for every course (Admin → Settings → Skill Up tests). */
export interface TestRules {
  quizzes: boolean;
  assignments: boolean;
  assessment: boolean;
  exam: boolean;
  certificates: boolean;
  quizPass: number;
  assessmentPass: number;
  examPass: number;
  /** Minutes allowed; 0 is no limit. */
  quizMinutes: number;
  assessmentMinutes: number;
  examMinutes: number;
  /** Questions in one exam, drawn from a larger bank. */
  examQuestions: number;
  /** Exam tries that didn't pass before a wait. */
  examTries: number;
  examWaitHours: number;
  /** The exam opens only once the final assessment is passed. */
  examNeedsAssessment: boolean;
  /** Percent of a mark lost for a wrong exam answer (never for an empty one). */
  examPenalty: number;
  /** Part marks for a partly right multiple choice, matching or ordering answer. */
  partMarks: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  /** Going back to an earlier question. */
  allowBack: boolean;
  /** Showing the right answers once a quiz or the assessment is handed in. */
  showAnswers: boolean;
  /** Showing them after an exam too. Off keeps the exam's questions worth asking again. */
  showExamAnswers: boolean;
  /** The kinds of question the exam may draw. */
  examTypes: QuestionType[];
  /** Courses whose exam is closed. */
  examClosed: string[];
}
export const RULES_DEFAULT: TestRules = {
  quizzes: true,
  assignments: true,
  assessment: true,
  exam: true,
  certificates: true,
  quizPass: 70,
  assessmentPass: 70,
  examPass: 70,
  quizMinutes: 0,
  assessmentMinutes: 30,
  examMinutes: 45,
  examQuestions: 30,
  examTries: 3,
  examWaitHours: 24,
  examNeedsAssessment: true,
  examPenalty: 0,
  partMarks: false,
  shuffleQuestions: true,
  shuffleOptions: true,
  allowBack: true,
  showAnswers: true,
  showExamAnswers: false,
  examTypes: QUESTION_TYPES.map((t) => t.id),
  examClosed: [],
};
/** The number settings: the least and most each may be, and what it's called. */
export const RULE_RANGE = {
  quizPass: [0, 100],
  assessmentPass: [0, 100],
  examPass: [1, 100],
  quizMinutes: [0, 180],
  assessmentMinutes: [0, 180],
  examMinutes: [5, 240],
  examQuestions: [5, 48],
  examTries: [1, 10],
  examWaitHours: [1, 720],
  examPenalty: [0, 100],
} as const satisfies Partial<Record<keyof TestRules, readonly [number, number]>>;

/** Whatever was stored or sent, made into rules that work: unknown fields dropped, numbers whole and in range. */
export function cleanRules(raw: unknown): TestRules {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out = { ...RULES_DEFAULT } as Record<string, unknown>;
  for (const k of Object.keys(RULES_DEFAULT) as (keyof TestRules)[]) {
    const v = r[k];
    if (k in RULE_RANGE) {
      const [min, max] = RULE_RANGE[k as keyof typeof RULE_RANGE];
      if (typeof v === "number" && Number.isFinite(v)) out[k] = Math.min(max, Math.max(min, Math.round(v)));
    } else if (typeof RULES_DEFAULT[k] === "boolean") {
      if (typeof v === "boolean") out[k] = v;
    } else if (k === "examTypes") {
      const types = Array.isArray(v) ? QUESTION_TYPES.map((t) => t.id).filter((t) => v.includes(t)) : [];
      if (types.length) out[k] = types;
    } else if (k === "examClosed" && Array.isArray(v)) out[k] = [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,80}$/.test(x)))].slice(0, 200);
  }
  return out as unknown as TestRules;
}

/** Minutes allowed, or null for no limit. */
export const minutesFor = (test: TestId, r: TestRules): number | null => (test === "exam" ? r.examMinutes : test === "assessment" ? r.assessmentMinutes : r.quizMinutes) || null;
export const passMark = (test: TestId, r: TestRules) => (test === "exam" ? r.examPass : test === "assessment" ? r.assessmentPass : r.quizPass);
export const testOn = (test: TestId, slug: string, r: TestRules) => (test === "exam" ? r.exam && !r.examClosed.includes(slug) : test === "assessment" ? r.assessment : r.quizzes);
/** A slow connection at the end of the time never costs an answer. */
export const GRACE_SECONDS = 60;

export const testName = (test: TestId, modules?: Course["modules"]) => {
  if (test === "exam") return "Certification exam";
  if (test === "assessment") return "Final assessment";
  const n = Number(test.slice(5));
  return modules && modules.length < 2 ? "Quiz" : `Module ${n} quiz`;
};

/* ---- What the browser gets ---- */

export interface AskedQuestion {
  id: string;
  type: QuestionType;
  q: string;
  options: string[];
  left?: string[];
  /** Multiple choice: how many to choose. */
  choose?: number;
}
/** A test being taken. */
export interface TestPaper {
  attempt: string;
  test: TestId;
  questions: AskedQuestion[];
  /** When it must be handed in; null when there's no limit. */
  endsAt: string | null;
  /** The server's clock when this was sent, so a wrong clock on the device can't change the time left. */
  now: string;
  /** What was saved so far, by question. */
  answers: Record<string, Response>;
  /** Questions marked to come back to. */
  marked: string[];
  allowBack: boolean;
  penalty: number;
  pass: number;
}
export interface ReviewedQuestion extends AskedQuestion {
  /** Their answer; null when left empty. */
  given: Response | null;
  answer: number[];
  accept?: string;
  /** 1 right, 0 wrong or empty, between for part marks, below 0 for a penalty. */
  mark: number;
  why: string;
  lesson: string;
}
export interface TestMark {
  test: TestId;
  percent: number;
  pass: number;
  right: number;
  wrong: number;
  empty: number;
  total: number;
  passed: boolean;
  /** How each lesson went, in lesson order. */
  lessons: { lesson: string; right: number; total: number }[];
  /** Every question with its answer; empty when the rules keep answers back. */
  review: ReviewedQuestion[];
  /** Set when this pass earned it. */
  certificate?: Certificate;
}
export interface Certificate {
  /** The public page's code: /certificate/<code>. */
  code: string;
  slug: string;
  course: string;
  name: string;
  /** ISO time. */
  at: string;
  percent: number;
}
/** One test handed in, for the admin's analytics. */
export interface TestEntry {
  slug: string;
  test: TestId;
  percent: number;
  passed: boolean;
  at: string;
  seconds: number;
}
export interface TestStanding {
  best: number;
  passed: boolean;
  tries: number;
}
export interface ExamStanding {
  /** Closed until the final assessment is passed, when the rules ask for that. */
  open: boolean;
  triesLeft: number;
  /** When the next try opens, once the tries are used up. */
  nextAt: string | null;
}
export type SavedAssignment = { text: string; at: string };
/** Everything the course page shows about a course's study pack. */
export interface StudyView {
  quizzes: { module: number; questions: number }[];
  assessmentQuestions: number;
  terms: StudyPack["terms"];
  sheet: StudySheet[];
  files: StudyFile[];
  assignments: (Omit<StudyAssignment, "model"> & { saved?: SavedAssignment; model?: string[] })[];
  results: Partial<Record<TestId, TestStanding>>;
  exam: ExamStanding;
  /** Tests started and not handed in yet. */
  running: TestId[];
  rules: TestRules;
  certificate: Certificate | null;
}

/* ---- Rules ---- */

const tidy = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\d),(?=\d{2,3}\b)/g, "$1")
    .replace(/[‘’`"'“”]/g, "")
    .replace(/(\d) (?=\d{3}\b)/g, "$1")
    .replace(/\/-/g, "")
    .replace(/[-–]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*[.%]$/, "")
    .replace(/^(?:₹|rs\.?|inr)\s*(?=\d)/, "");

/** An answer counts as empty until something is chosen or typed. */
export const answered = (r: Response | null | undefined): r is Response => (typeof r === "string" ? r.trim() !== "" : !!r?.some((n) => n >= 0));

/** How much of a question an answer earns, 0 to 1. `given` uses the question's own option places. */
export function earned(q: StudyQuestion, given: Response | null, partMarks: boolean): number {
  if (!answered(given)) return 0;
  if (q.type === "fill") return typeof given === "string" && (q.accept ?? []).some((a) => tidy(a) === tidy(given)) ? 1 : 0;
  if (typeof given === "string") return 0;
  if (q.type === "match" || q.type === "order") {
    const hit = q.answer.filter((a, i) => given[i] === a).length;
    return hit === q.answer.length && given.length === q.answer.length ? 1 : partMarks ? hit / q.answer.length : 0;
  }
  const picks = new Set(given);
  const hit = q.answer.filter((a) => picks.has(a)).length;
  const miss = picks.size - hit;
  if (hit === q.answer.length && !miss) return 1;
  return partMarks && q.type === "multi" ? Math.max(0, hit - miss) / q.answer.length : 0;
}

/** Marks a paper. An empty answer earns nothing and costs nothing; a wrong one costs the penalty. */
export function markPaper(items: readonly { q: StudyQuestion; given: Response | null }[], { pass, penalty, partMarks }: { pass: number; penalty: number; partMarks: boolean }) {
  const lessons = new Map<string, { lesson: string; right: number; total: number }>();
  const marks = items.map(({ q, given }) => {
    const e = earned(q, given, partMarks);
    const row = lessons.get(q.lesson) ?? { lesson: q.lesson, right: 0, total: 0 };
    lessons.set(q.lesson, { ...row, right: row.right + (e === 1 ? 1 : 0), total: row.total + 1 });
    return e === 0 && answered(given) ? 0 - penalty / 100 : e;
  });
  const empty = items.filter((x) => !answered(x.given)).length;
  const right = marks.filter((m) => m === 1).length;
  const total = items.length;
  // Rounded down (after settling 0.1 + 0.2), so 69.6% never reads as a pass.
  const percent = total ? Math.max(0, Math.floor(Number(((marks.reduce((a, b) => a + b, 0) / total) * 100).toFixed(6)))) : 0;
  return { marks, right, empty, wrong: total - right - empty, total, percent, pass, passed: total > 0 && percent >= pass, lessons: [...lessons.values()].sort((a, b) => a.lesson.localeCompare(b.lesson)) };
}

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** `n` questions from a bank, spread evenly over its lessons, in a random order. */
export function draw(bank: readonly StudyQuestion[], n: number, random: () => number = Math.random): StudyQuestion[] {
  const byLesson = new Map<string, StudyQuestion[]>();
  for (const q of shuffled(bank, random)) byLesson.set(q.lesson, [...(byLesson.get(q.lesson) ?? []), q]);
  const piles = shuffled([...byLesson.values()], random);
  const out: StudyQuestion[] = [];
  for (let round = 0; out.length < Math.min(n, bank.length); round++) for (const pile of piles) if (pile[round] && out.length < n) out.push(pile[round]);
  return shuffled(out, random);
}

/** Where a member stands with the exam, from when their unsuccessful tries began. */
export function examStanding({ open, tries, rules, now = new Date() }: { open: boolean; tries: readonly string[]; rules: Pick<TestRules, "examTries" | "examWaitHours">; now?: Date }): ExamStanding {
  const since = now.getTime() - rules.examWaitHours * 3_600_000;
  const recent = tries.map((t) => Date.parse(t)).filter((t) => t > since).sort((a, b) => a - b);
  const triesLeft = Math.max(0, rules.examTries - recent.length);
  return { open, triesLeft, nextAt: triesLeft ? null : new Date(recent[recent.length - rules.examTries] + rules.examWaitHours * 3_600_000).toISOString() };
}

/** A name fit for a certificate: one line, letters in any script, at most 80 characters; null when it isn't one. */
export function certificateName(raw: unknown): string | null {
  const s = typeof raw === "string" ? raw.normalize("NFC").replace(/\s+/g, " ").trim() : "";
  return s.length >= 2 && s.length <= 80 && /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .,'’()-]*$/u.test(s) ? s : null;
}

export const fileSize = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);
