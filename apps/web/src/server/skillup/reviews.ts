import { lessonKey, lessonsOf, type Course } from "@/domain/skills/courses";
import { MIN_LEARNERS, REVIEW_ID, readReviewLog, reviewName, totalsOf, type CourseReviews, type StoredReview } from "@/domain/skills/reviews";
import { newId } from "@/lib/ids";
import type { Session } from "../auth";
import { HiringError } from "../hiring";
import { fileReport, reports } from "../modules/safety";
import { memberDecisions } from "../moderation";
import { audit, gate } from "../network/network";
import { HIDE_AT } from "../network/social";
import { stateStore } from "../state";
import { suspendedIds } from "../suspensions";
import { parts, type Doc } from "./across";

/**
 * Course ratings and reviews, and how many members have started each course (owner, 2026-12-24). A review is kept in its
 * writer's own document, so it leaves with their account. This file reads those documents across members, and lets out
 * only what a review shows (stars, words, first name and initial, date) and counts; never an account id, or who is
 * learning what. Reports go to Admin → Moderation; three reporters hide a review until an admin decides.
 */
export const SKILL_UP = "skillup";
const STORE = "wj.coursereviews" as const;
const SHOWN = 60;
const KEEP_MS = 5 * 60_000;

type Written = StoredReview & { slug: string; tenant: string };
let kept: { at: number; written: Written[]; learners: Map<string, number> } | null = null;
export const forgetReviewsForTests = () => {
  kept = null;
};

async function written(): Promise<Written[]> {
  return [...(await parts(STORE, { reviews: ["reviews"] }))].flatMap(([tenant, doc]) => Object.entries(readReviewLog(doc).reviews).map(([slug, r]) => ({ ...r, slug, tenant })));
}
async function everyone() {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept;
  const [all, career] = await Promise.all([written(), parts("wj.career", { watched: ["state", "courseLessonsWatched"], last: ["state", "courseLastLessons"] })]);
  const learners = new Map<string, number>();
  for (const c of career.values()) {
    const watched = Array.isArray(c.watched) ? c.watched.filter((x): x is string => typeof x === "string").map((k) => k.split("/")[0]) : [];
    const last = c.last && typeof c.last === "object" ? Object.keys(c.last) : [];
    for (const slug of new Set([...watched, ...last])) learners.set(slug, (learners.get(slug) ?? 0) + 1);
  }
  kept = { at: Date.now(), written: all, learners };
  return kept;
}

/** Who reported each review, by its id. */
async function reporters(): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  for (const r of await reports().find({ module: SKILL_UP, subject_kind: "message" }, { limit: 5000 })) out.set(r.subject_id, (out.get(r.subject_id) ?? new Set()).add(r.reporter_tenant));
  return out;
}

/** Which reviews nobody sees: hidden by an admin, or by enough reporters until an admin decides. */
async function hiddenReviews(told: Map<string, Set<string>>): Promise<(id: string) => boolean> {
  const decided = await memberDecisions();
  return (id) => {
    const shown = decided[`${SKILL_UP}:message:${id}`]?.shown;
    return shown === false || (shown !== true && (told.get(id)?.size ?? 0) >= HIDE_AT);
  };
}

/** Each course's ratings as members see them, from the accounts that count: how many and their average, nothing else. */
export async function ratingTotals(counts: (tenant: string) => boolean): Promise<Map<string, { count: number; average: number | null }>> {
  const [all, hidden, suspended] = await Promise.all([written(), reporters().then(hiddenReviews), suspendedIds()]);
  const by = new Map<string, Written[]>();
  for (const r of all) if (counts(r.tenant) && !suspended.has(r.tenant) && !hidden(r.id)) by.set(r.slug, [...(by.get(r.slug) ?? []), r]);
  return new Map([...by].map(([slug, list]) => [slug, { count: list.length, average: totalsOf(list).average }]));
}

const own = async (tenantId: string) => readReviewLog((await stateStore.get(tenantId, STORE))?.state);
async function standing(tenantId: string, course: Course) {
  const state = ((await stateStore.get(tenantId, "wj.career"))?.state as Doc | undefined)?.state as Doc | undefined;
  const watched = new Set(Array.isArray(state?.courseLessonsWatched) ? (state.courseLessonsWatched as unknown[]) : []);
  return { mayReview: lessonsOf(course).some((l) => watched.has(lessonKey(course, l))), name: reviewName((state?.dna as Doc | undefined)?.name) };
}

/** A course's ratings and reviews as this member sees them. The route checks they may see the course. */
export async function reviewsFor(s: Session, course: Course): Promise<CourseReviews> {
  const reported = reporters();
  const [all, log, me, told, hidden, suspended] = await Promise.all([everyone(), own(s.tenantId), standing(s.tenantId, course), reported, reported.then(hiddenReviews), suspendedIds(s.tenantId)]);
  const mine = log.reviews[course.slug] ?? null;
  const others = all.written.filter((r) => r.slug === course.slug && r.tenant !== s.tenantId && !suspended.has(r.tenant) && !hidden(r.id));
  const learners = all.learners.get(course.slug) ?? 0;
  return {
    learners: learners >= MIN_LEARNERS ? learners : null,
    ...totalsOf(mine && !hidden(mine.id) ? [...others, mine] : others),
    reviews: others
      .filter((r) => r.text && !told.get(r.id)?.has(s.tenantId))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, SHOWN)
      .map(({ id, stars, text, name, at }) => ({ id, stars, text, name, at })),
    mine,
    ...me,
  };
}

/** The member's own press of Post: their one review of the course, new or changed. */
export async function saveReview(s: Session, course: Course, input: { stars: number; text: string }, confirmed: boolean): Promise<void> {
  const me = await standing(s.tenantId, course);
  if (!me.mayReview) throw new HiringError("Finish a lesson first, then rate the course.", 409);
  await gate(s.tenantId, "network.post", confirmed, "Posting");
  const log = await own(s.tenantId);
  const old = log.reviews[course.slug];
  // A changed review keeps its id, so one that was hidden stays hidden.
  const review: StoredReview = { id: old?.id ?? newId("cr"), ...input, name: me.name, at: new Date().toISOString() };
  await stateStore.put(s.tenantId, STORE, { reviews: { ...log.reviews, [course.slug]: review } });
  kept = null;
  await audit(s.tenantId, "network.post", review.id, old ? "COURSE_REVIEW_CHANGED" : "COURSE_REVIEWED");
}

export async function removeReview(s: Session, slug: string): Promise<void> {
  const { [slug]: old, ...rest } = (await own(s.tenantId)).reviews;
  if (!old) return;
  await stateStore.put(s.tenantId, STORE, { reviews: rest });
  kept = null;
  await audit(s.tenantId, "network.post", old.id, "COURSE_REVIEW_REMOVED");
}

/** Report someone's review of a course the reporter sees. The writer isn't told; the reporter stops seeing it at once. */
export async function reportReview(s: Session, course: Course, id: unknown, reason: string): Promise<void> {
  const r = typeof id === "string" && REVIEW_ID.test(id) ? (await everyone()).written.find((x) => x.id === id && x.slug === course.slug) : undefined;
  if (!r || r.tenant === s.tenantId) throw new HiringError("That review isn't there any more.", 404);
  await fileReport(SKILL_UP, s.tenantId, { kind: "message", id: r.id, tenant: r.tenant }, reason);
}

/** Admin → Moderation: the reported reviews that are still there, by id, with their writer's account (server only). */
export async function reviewsById(ids: readonly string[]): Promise<Map<string, Written>> {
  if (!ids.length) return new Map();
  const want = new Set(ids);
  return new Map((await written()).filter((r) => want.has(r.id)).map((r) => [r.id, r]));
}
