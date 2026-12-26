import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Course } from "@/domain/skills/courses";
import { answered, certificateName, cleanRules, downloadsOf, draw, examStanding, GRACE_SECONDS, markPaper, minutesFor, passMark, shuffled, testOn, type Certificate, type TestEntry, type Response, type ReviewedQuestion, type StudyPack, type StudyQuestion, type StudyView, type TestId, type TestMark, type TestPaper, type TestRules, type TestStanding } from "@/domain/skills/study";
import { PLATFORM_TENANT } from "../billing/plansConfig";
import { derivedKey } from "../secrets";
import { stateStore } from "../state";
import { signedUrl, type MediaKeys } from "./courseMedia";

/**
 * A course's quizzes, assignments, assessment, certification exam and downloads (owner, 2026-12-23).
 *
 * The pack (`<course>/study.json`) is in the private media bucket, because this repository is public and an answer in it
 * would be readable by anyone. The server draws the questions, holds the time and marks the answers; an answer reaches a
 * browser only after a quiz or the assessment is handed in, and an exam's never does. What a member has done is in
 * `wj.study`, a document only these functions write, removed with the account; a certificate's public link names no one
 * and finds the certificate in that document, so it stops working when the account is deleted.
 */
const STORE = "wj.study" as const;
const PACK_MS = 10 * 60_000;
const packs = new Map<string, { at: number; pack: StudyPack | null }>();
export const resetPacksForTests = () => packs.clear();

/** The course's pack; null when it has none yet. Throws when the storage can't be reached. */
export async function studyPack(slug: string, keys: MediaKeys): Promise<StudyPack | null> {
  const kept = packs.get(slug);
  if (kept && Date.now() - kept.at < PACK_MS) return kept.pack;
  const r = await fetch(signedUrl(keys, `${slug}/study.json`, { seconds: 60 }), { cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (!r.ok && r.status !== 404) throw new Error(`study.json: ${r.status}`);
  const pack = r.ok ? ((await r.json()) as StudyPack) : null;
  if (pack && pack.version !== 1) throw new Error("study.json: unknown version");
  packs.set(slug, { at: Date.now(), pack });
  return pack;
}

/** The rules in force; the usual ones when none are saved or they can't be read. */
export async function testRules(): Promise<TestRules> {
  return cleanRules((await stateStore.get(PLATFORM_TENANT, "wj.studyrules").catch(() => undefined))?.state);
}
export async function saveTestRules(raw: unknown): Promise<TestRules> {
  const rules = cleanRules(raw);
  await stateStore.put(PLATFORM_TENANT, "wj.studyrules", rules);
  return rules;
}

interface Attempt {
  id: string;
  slug: string;
  test: TestId;
  questions: string[];
  /** For each question, which option of the pack's is shown in each place. */
  orders: number[][];
  startedAt: string;
  endsAt: string | null;
  /** The rules it began under: changing them never changes a test someone is sitting. */
  pass: number;
  penalty: number;
  partMarks: boolean;
  /** Saved as they go, in the places shown. */
  answers: Record<string, Response>;
  marked: string[];
  name?: string;
}
interface Doc {
  open: Attempt[];
  results: Record<string, Partial<Record<TestId, TestStanding>>>;
  /** When each exam try that didn't pass began, by course. */
  examTries: Record<string, string[]>;
  assignments: Record<string, { text: string; at: string }>;
  certificates: (Omit<Certificate, "code"> & { id: string })[];
  /** Each test handed in, oldest first. */
  log: TestEntry[];
  /** For each question met, by "<course>/<test>/<question>": times asked, and times fully right. */
  asked: Record<string, [asked: number, right: number]>;
}
const MAX_LOG = 300;
const MAX_ASKED = 4000;
const load = async (tenantId: string): Promise<Doc> => ({ open: [], results: {}, examTries: {}, assignments: {}, certificates: [], log: [], asked: {}, ...((await stateStore.get(tenantId, STORE))?.state as Partial<Doc> | undefined) });
const save = (tenantId: string, doc: Doc) => stateStore.put(tenantId, STORE, doc);

export class StudyError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const bankOf = (pack: StudyPack, test: TestId): StudyQuestion[] => (test === "exam" ? pack.exam : test === "assessment" ? pack.assessment : (pack.quizzes[test.slice(5)] ?? []));
const inTime = (a: Attempt, now: Date) => !a.endsAt || now.getTime() <= Date.parse(a.endsAt) + GRACE_SECONDS * 1000;
const passed = (doc: Doc, slug: string, test: TestId) => !!doc.results[slug]?.[test]?.passed;
const standing = (doc: Doc, slug: string, rules: TestRules, now: Date) => examStanding({ open: !rules.examNeedsAssessment || !rules.assessment || passed(doc, slug, "assessment"), tries: doc.examTries[slug] ?? [], rules, now });

/** Only answers to this paper's questions, in the shape each kind takes. */
function cleanAnswers(a: Attempt, bank: StudyQuestion[], raw: unknown): Record<string, Response> {
  const given = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const out: Record<string, Response> = {};
  for (const id of a.questions) {
    const q = bank.find((x) => x.id === id);
    const v = given[id];
    if (!q || v === undefined || v === null) continue;
    if (q.type === "fill") {
      if (typeof v === "string") out[id] = v.slice(0, 80);
    } else if (Array.isArray(v) && v.length <= 12 && v.every((n) => Number.isInteger(n) && n >= -1 && n < q.options.length)) out[id] = v as number[];
  }
  return out;
}

/* ---- A certificate's public code: the account and the certificate's id, encrypted, so the link itself says nothing. ---- */
const codeKey = () => derivedKey("wonderjobs/skill-up-certificate/aes-256-gcm/v1");
export function certificateCode(tenantId: string, id: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", codeKey(), iv);
  const data = Buffer.concat([c.update(`${id}|${tenantId}`, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64url");
}
function readCode(code: string): { tenantId: string; id: string } | null {
  if (!/^[\w-]{40,300}$/.test(code)) return null;
  try {
    const b = Buffer.from(code, "base64url");
    const d = createDecipheriv("aes-256-gcm", codeKey(), b.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(b.subarray(12, 28));
    const text = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
    const at = text.indexOf("|");
    return at > 0 ? { id: text.slice(0, at), tenantId: text.slice(at + 1) } : null;
  } catch {
    return null;
  }
}
const published = (tenantId: string, { id, ...c }: Doc["certificates"][number]): Certificate => ({ ...c, code: certificateCode(tenantId, id) });

/** The certificate behind a public link; null when the link is wrong or the account is gone. */
export async function certificateByCode(code: string): Promise<Certificate | null> {
  const at = readCode(code);
  if (!at) return null;
  const c = (await load(at.tenantId)).certificates.find((x) => x.id === at.id);
  return c ? { slug: c.slug, course: c.course, name: c.name, at: c.at, percent: c.percent, code } : null;
}
export const certificatesOf = async (tenantId: string): Promise<Certificate[]> => (await load(tenantId)).certificates.map((c) => published(tenantId, c)).reverse();

const asked = (q: StudyQuestion, order: number[]) => ({ id: q.id, type: q.type, q: q.q, options: order.map((o) => q.options[o]), ...(q.left ? { left: q.left } : {}), ...(q.type === "multi" ? { choose: q.answer.length } : {}) });

/** Marks one attempt, takes it off the open list and records how it went. Changes `doc`; the caller saves it. */
function settle(tenantId: string, doc: Doc, course: Pick<Course, "slug" | "title">, a: Attempt, bank: StudyQuestion[], rules: TestRules, now: Date): TestMark {
  const items = a.questions.flatMap((id, i) => {
    const q = bank.find((x) => x.id === id);
    if (!q) return [];
    const shown = a.answers[id] ?? null;
    // The places shown, turned back into the pack's own.
    return [{ q, order: a.orders[i], shown, given: Array.isArray(shown) ? shown.map((n) => (n < 0 ? -1 : a.orders[i][n])) : shown }];
  });
  const { marks, ...m } = markPaper(items, a);
  doc.open = doc.open.filter((x) => x.id !== a.id);
  const before = doc.results[course.slug]?.[a.test];
  doc.results[course.slug] = { ...doc.results[course.slug], [a.test]: { best: Math.max(before?.best ?? 0, m.percent), passed: !!before?.passed || m.passed, tries: (before?.tries ?? 0) + 1 } };
  // Handed in when its time ran out, not when it was next looked at.
  const at = a.endsAt && a.endsAt < now.toISOString() ? a.endsAt : now.toISOString();
  doc.log = [...doc.log, { slug: course.slug, test: a.test, percent: m.percent, passed: m.passed, at, seconds: Math.max(0, Math.round((Date.parse(at) - Date.parse(a.startedAt)) / 1000)) }].slice(-MAX_LOG);
  items.forEach(({ q }, i) => {
    const key = `${course.slug}/${a.test}/${q.id}`;
    const [n, right] = doc.asked[key] ?? [0, 0];
    if (n || Object.keys(doc.asked).length < MAX_ASKED) doc.asked[key] = [n + 1, right + (marks[i] === 1 ? 1 : 0)];
  });
  let certificate: Certificate | undefined;
  if (a.test === "exam" && m.passed) {
    doc.examTries[course.slug] = [];
    if (rules.certificates) {
      let c = doc.certificates.find((x) => x.slug === course.slug);
      if (!c) {
        c = { id: randomBytes(6).toString("base64url"), slug: course.slug, course: course.title, name: a.name ?? "", at: now.toISOString(), percent: m.percent };
        doc.certificates.push(c);
      }
      certificate = published(tenantId, c);
    }
  }
  const show = a.test === "exam" ? rules.showExamAnswers : rules.showAnswers;
  const review: ReviewedQuestion[] = show ? items.map(({ q, order, shown }, i) => ({ ...asked(q, order), given: answered(shown) ? shown : null, answer: q.answer.map((n) => order.indexOf(n)), ...(q.accept ? { accept: q.accept[0] } : {}), mark: marks[i], why: q.why, lesson: q.lesson })) : [];
  return { test: a.test, ...m, review, ...(certificate ? { certificate } : {}) };
}

/** Hands in every test of this course whose time ran out, with what was saved. True when there was one. */
function settleLate(tenantId: string, doc: Doc, course: Pick<Course, "slug" | "title">, pack: StudyPack, rules: TestRules, now: Date) {
  const late = doc.open.filter((a) => a.slug === course.slug && !inTime(a, now));
  for (const a of late) settle(tenantId, doc, course, a, bankOf(pack, a.test), rules, now);
  return late.length > 0;
}

/** Everything the course page shows. No question, answer or unseen model answer is in it. */
export async function studyView(tenantId: string, course: Pick<Course, "slug" | "title">, pack: StudyPack, now = new Date()): Promise<StudyView> {
  const { slug } = course;
  const [doc, rules] = await Promise.all([load(tenantId), testRules()]);
  if (settleLate(tenantId, doc, course, pack, rules, now)) await save(tenantId, doc);
  const cert = doc.certificates.find((c) => c.slug === slug);
  return {
    quizzes: Object.entries(pack.quizzes).map(([m, q]) => ({ module: Number(m), questions: q.length })),
    assessmentQuestions: pack.assessment.length,
    terms: pack.terms,
    sheet: pack.sheet,
    files: downloadsOf(pack),
    assignments: rules.assignments
      ? pack.assignments.map(({ model, ...a }) => {
          const saved = doc.assignments[`${slug}/${a.module}`];
          return saved ? { ...a, saved, model } : a;
        })
      : [],
    results: doc.results[slug] ?? {},
    exam: standing(doc, slug, rules, now),
    running: doc.open.filter((a) => a.slug === slug).map((a) => a.test),
    rules,
    certificate: cert ? published(tenantId, cert) : null,
  };
}

const paperOf = (a: Attempt, bank: StudyQuestion[], rules: TestRules, now: Date): TestPaper => ({
  attempt: a.id,
  test: a.test,
  endsAt: a.endsAt,
  now: now.toISOString(),
  answers: a.answers,
  marked: a.marked,
  allowBack: rules.allowBack,
  penalty: a.penalty,
  pass: a.pass,
  questions: a.questions.flatMap((id, i) => {
    const q = bank.find((x) => x.id === id);
    return q ? [asked(q, a.orders[i])] : [];
  }),
});

/** Starts a test, or hands back the one already started, with its answers, while its time lasts. */
export async function startTest(tenantId: string, course: Pick<Course, "slug" | "title">, pack: StudyPack, test: TestId, name?: unknown, now = new Date()): Promise<TestPaper> {
  const { slug } = course;
  const [doc, rules] = await Promise.all([load(tenantId), testRules()]);
  const bank = bankOf(pack, test);
  if (!bank.length || !testOn(test, slug, rules)) throw new StudyError("That test isn't open.", 404);
  if (settleLate(tenantId, doc, course, pack, rules, now)) await save(tenantId, doc);
  const running = doc.open.find((a) => a.slug === slug && a.test === test);
  // The questions may have been replaced since; then it starts afresh.
  if (running && running.questions.every((id) => bank.some((q) => q.id === id))) return paperOf(running, bank, rules, now);
  let holder: string | undefined;
  if (test === "exam") {
    if (passed(doc, slug, "exam")) throw new StudyError("You've already passed this exam.", 409);
    const s = standing(doc, slug, rules, now);
    if (!s.open) throw new StudyError("Pass the final assessment first.", 403);
    if (!s.triesLeft) throw new StudyError("You've used your tries for now.", 403);
    const n = certificateName(name);
    if (!n) throw new StudyError("Enter your name as it should appear on the certificate.", 400);
    holder = n;
  }
  const mayAsk = test === "exam" ? bank.filter((q) => rules.examTypes.includes(q.type)) : bank;
  let questions = test === "exam" ? draw(mayAsk.length ? mayAsk : bank, rules.examQuestions) : rules.shuffleQuestions ? shuffled(bank, Math.random) : [...bank];
  if (!rules.shuffleQuestions) questions = questions.sort((a, b) => bank.indexOf(a) - bank.indexOf(b));
  const minutes = minutesFor(test, rules);
  const places = (q: StudyQuestion) => q.options.map((_, i) => i);
  const attempt: Attempt = {
    id: randomBytes(9).toString("base64url"),
    slug,
    test,
    questions: questions.map((q) => q.id),
    orders: questions.map((q) => (rules.shuffleOptions && q.type !== "truefalse" && q.type !== "order" ? shuffled(places(q), Math.random) : places(q))),
    startedAt: now.toISOString(),
    endsAt: minutes ? new Date(now.getTime() + minutes * 60_000).toISOString() : null,
    pass: passMark(test, rules),
    penalty: test === "exam" ? rules.examPenalty : 0,
    partMarks: rules.partMarks,
    answers: {},
    marked: [],
    ...(holder ? { name: holder } : {}),
  };
  // A try counts from when it starts, so leaving an exam can't be used to see more questions.
  if (test === "exam") doc.examTries[slug] = [...(doc.examTries[slug] ?? []), attempt.startedAt].slice(-20);
  doc.open = [...doc.open.filter((a) => !(a.slug === slug && a.test === test)), attempt].slice(-20);
  await save(tenantId, doc);
  return paperOf(attempt, bank, rules, now);
}

const openAttempt = (doc: Doc, slug: string, id: unknown) => {
  const a = doc.open.find((x) => x.id === id && x.slug === slug);
  if (!a) throw new StudyError("This test was already handed in.", 409);
  return a;
};
const notes = (a: Attempt, raw: unknown) => (Array.isArray(raw) ? a.questions.filter((id) => raw.includes(id)) : a.marked);

/** Keeps the answers so far, so a closed tab or a lost connection costs nothing. */
export async function saveAnswers(tenantId: string, slug: string, pack: StudyPack, attemptId: unknown, answers: unknown, marked: unknown, now = new Date()): Promise<{ savedAt: string }> {
  const doc = await load(tenantId);
  const a = openAttempt(doc, slug, attemptId);
  if (!inTime(a, now)) throw new StudyError("The time is up.", 409);
  a.answers = cleanAnswers(a, bankOf(pack, a.test), answers);
  a.marked = notes(a, marked);
  await save(tenantId, doc);
  return { savedAt: now.toISOString() };
}

/** Marks a test once and records it. Handed in late, what was saved in time is marked. */
export async function submitTest(tenantId: string, course: Pick<Course, "slug" | "title">, pack: StudyPack, attemptId: unknown, answers: unknown, now = new Date()): Promise<TestMark> {
  const [doc, rules] = await Promise.all([load(tenantId), testRules()]);
  const a = openAttempt(doc, course.slug, attemptId);
  const bank = bankOf(pack, a.test);
  if (inTime(a, now)) a.answers = cleanAnswers(a, bank, answers);
  const mark = settle(tenantId, doc, course, a, bank, rules, now);
  await save(tenantId, doc);
  return mark;
}

export const MAX_ANSWER = 6000;
/** Keeps the learner's own answer, then shows the model answer to compare it with. */
export async function saveAssignment(tenantId: string, slug: string, pack: StudyPack, module: unknown, text: unknown, now = new Date()): Promise<{ saved: { text: string; at: string }; model: string[] }> {
  const a = pack.assignments.find((x) => x.module === module);
  if (!a) throw new StudyError("That assignment isn't available.", 404);
  const t = typeof text === "string" ? text.trim() : "";
  if (t.length < 20) throw new StudyError("Write your answer first, then compare it.", 400);
  if (t.length > MAX_ANSWER) throw new StudyError(`Keep your answer under ${MAX_ANSWER.toLocaleString("en-IN")} characters.`, 400);
  const doc = await load(tenantId);
  const saved = { text: t, at: now.toISOString() };
  doc.assignments[`${slug}/${a.module}`] = saved;
  await save(tenantId, doc);
  return { saved, model: a.model };
}

