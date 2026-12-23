import { clock, isWritten, lessonsOf, type Course, type CourseLesson } from "./courses";

/**
 * Sharing a course or a lesson the way The Ways Of Wise shares an episode (owner, 2026-12-23): a message the sender can
 * change, the link apart from it, and a random code on the link that says how many friends opened it, never who sent it.
 */
export const MESSAGE_MAX = 1000;

/** What the message starts as; the sender changes it as they like. */
export function shareMessage(course: Course, lesson?: CourseLesson): string {
  if (!lesson) return `Thought you'd like this ${course.charged ? "" : "free "}course: “${course.title}”. ${course.summary}`;
  const minutes = Math.max(1, Math.round(lesson.seconds / 60));
  return `Thought you'd find this useful: “${lesson.title}”, a ${minutes}-minute ${lesson.written ? "read" : "video"} from ${course.title}. ${lesson.goal}`;
}

/** The seconds a link starts the video at; 0 (the beginning) for anything else, or a moment too near either end. */
export function startOf(raw: unknown, lesson: Pick<CourseLesson, "seconds" | "written"> | undefined): number {
  const n = typeof raw === "number" ? Math.floor(raw) : typeof raw === "string" && /^\d{1,5}$/.test(raw) ? Number(raw) : 0;
  return lesson && !lesson.written && n > 5 && n < lesson.seconds - 3 ? n : 0;
}

export const SHARE_CODE = /^[a-z0-9]{8}$/;
export const readShareCode = (raw: unknown): string | undefined => (typeof raw === "string" && SHARE_CODE.test(raw) ? raw : undefined);
/** A new link's code: random, so it says nothing about the sender. */
export function newShareCode(): string {
  const letters = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  // 252 is the last multiple of 36 in a byte: above it some letters would come up more often.
  while (out.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 252 && out.length < 8) out += letters[b % 36];
  return out;
}

/** The query a shared link carries: the moment to start at, then the code. */
export const shareQuery = (start: number, code?: string) => {
  const q = new URLSearchParams();
  if (start) q.set("t", String(start));
  if (code) q.set("r", code);
  return q.size ? `?${q}` : "";
};

/** One line under a shared link's title in a chat: what it teaches, its length and where it starts. */
export function previewText(course: Course, lesson?: CourseLesson, start = 0): string {
  if (!lesson) return `${course.summary} ${lessonsOf(course).length} ${isWritten(course) ? "lessons to read" : "video lessons"}${course.charged ? "" : ", free"}.`;
  return [lesson.goal, `${clock(lesson.seconds)} min${start ? `, starts at ${clock(start)}` : ""}`].join(" ");
}

/** A course ("iam-season-1") or a lesson of it ("iam-season-1/1.2"). */
export interface SharedItem {
  code: string;
  item: string;
  at: string;
}
/** A member's own record (`wj.courseshares`): the links they made, and those from others that they opened. */
export interface ShareLog {
  sent: SharedItem[];
  got: SharedItem[];
}
/** Kept each way; the oldest go first. */
export const KEEP_SHARES = 100;

const items = (v: unknown): SharedItem[] => (Array.isArray(v) ? v.filter((x): x is SharedItem => !!readShareCode(x?.code) && typeof x.item === "string" && typeof x.at === "string") : []);
export const readShareLog = (raw: unknown): ShareLog => {
  const r = (raw ?? {}) as Partial<ShareLog>;
  return { sent: items(r.sent), got: items(r.got) };
};

/** The log with a link added, newest first; the same log when it adds nothing: a code seen before, or their own link opened. */
export function addShare(log: ShareLog, way: "sent" | "got", entry: SharedItem): ShareLog {
  if ([...log.sent, ...log.got].some((s) => s.code === entry.code)) return log;
  return { ...log, [way]: [entry, ...log[way]].slice(0, KEEP_SHARES) };
}

export interface MySharing {
  /** What others sent them, newest first, each once. */
  received: string[];
  /** What they sent, newest first, each once, with how many people opened it. */
  sent: { item: string; opened: number }[];
}
/** `openers`: for each code, the people who opened that link. Only the counts leave here. */
export function mySharing(log: ShareLog, openers: ReadonlyMap<string, readonly string[]>): MySharing {
  const sent = new Map<string, Set<string>>();
  for (const s of log.sent) {
    const people = sent.get(s.item) ?? new Set();
    openers.get(s.code)?.forEach((p) => people.add(p));
    sent.set(s.item, people);
  }
  return { received: [...new Set(log.got.map((g) => g.item))], sent: [...sent].map(([item, people]) => ({ item, opened: people.size })) };
}
