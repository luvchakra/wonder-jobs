/**
 * Course ratings and reviews (owner, 2026-12-24, from Udemy's course page). Only members who finished a lesson can
 * leave one, one each per course, and only what members wrote is ever shown or counted.
 */
export interface StoredReview {
  id: string;
  stars: number;
  text: string;
  /** As other members see it: first name and the last name's initial. */
  name: string;
  at: string;
}
/** A member's own document (`wj.coursereviews`): their review of each course, by slug. */
export type ReviewLog = { reviews: Record<string, StoredReview> };

export interface CourseReviews {
  /** How many members have started the course; null while too few to say without pointing at someone. */
  learners: number | null;
  count: number;
  /** To one decimal; null with no ratings. */
  average: number | null;
  /** How many gave 5, 4, 3, 2 and 1 stars. */
  spread: [number, number, number, number, number];
  /** Those with words, newest first; the viewer's own isn't among them. */
  reviews: StoredReview[];
  mine: StoredReview | null;
  /** They have finished a lesson, so they can rate it. */
  mayReview: boolean;
  /** The name their review would show. */
  name: string;
}

export const REVIEW_MAX = 1000;
/** Fewer learners than this aren't counted out loud. */
export const MIN_LEARNERS = 5;
export const REVIEW_ID = /^cr_[A-Za-z0-9_-]{6,40}$/;

const isStars = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5;

export function readReviewInput(stars: unknown, text: unknown): { stars: number; text: string } | null {
  if (!isStars(stars) || (text !== undefined && typeof text !== "string")) return null;
  const words = (text ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return words.length > REVIEW_MAX ? null : { stars, text: words };
}

/** Whatever is stored, only whole reviews come out. */
export function readReviewLog(raw: unknown): ReviewLog {
  const r = (raw as { reviews?: unknown } | null)?.reviews;
  if (!r || typeof r !== "object" || Array.isArray(r)) return { reviews: {} };
  return {
    reviews: Object.fromEntries(
      Object.entries(r).filter(([, v]) => {
        const x = v as Partial<StoredReview> | null;
        return !!x && typeof x.id === "string" && REVIEW_ID.test(x.id) && isStars(x.stars) && typeof x.text === "string" && typeof x.name === "string" && typeof x.at === "string";
      }),
    ) as ReviewLog["reviews"],
  };
}

/** "Asha R." from "Asha Rao"; never the whole name. */
export function reviewName(full: unknown): string {
  const parts = typeof full === "string" ? full.trim().split(/\s+/).filter(Boolean) : [];
  if (!parts.length) return "A learner";
  const last = parts.length > 1 ? ` ${[...parts[parts.length - 1]][0].toUpperCase()}.` : "";
  return `${parts[0].slice(0, 30)}${last}`;
}

export function totalsOf(all: readonly Pick<StoredReview, "stars">[]): Pick<CourseReviews, "count" | "average" | "spread"> {
  const spread: CourseReviews["spread"] = [0, 0, 0, 0, 0];
  for (const r of all) spread[5 - r.stars]++;
  return { count: all.length, average: all.length ? Math.round((all.reduce((n, r) => n + r.stars, 0) / all.length) * 10) / 10 : null, spread };
}
