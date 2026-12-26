/**
 * The Founding member badge: for the first members to join (owner's plan, 2026-12-26: the first 100 real members,
 * leaving out test accounts). Every member has a number, given once in the order they joined; this rule reads it, so
 * changing the rule in Admin → Founding members changes who has the badge at once, and undoing the change undoes it.
 */
export interface FoundingRule {
  on: boolean;
  /** How many members carry the badge. */
  limit: number;
  /** Member numbers an admin left out: they carry no badge, and their places go to the next members. */
  leftOut: number[];
}
export const FOUNDING_DEFAULT: FoundingRule = { on: true, limit: 100, leftOut: [] };
export const FOUNDING_MAX = 10_000;

const whole = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

/** What is stored, made safe: anything unreadable falls back to the default rule. */
export function cleanFounding(v: unknown): FoundingRule {
  const r = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof FoundingRule, unknown>>;
  return {
    on: r.on !== false,
    limit: whole(r.limit) ? Math.min(r.limit, FOUNDING_MAX) : FOUNDING_DEFAULT.limit,
    leftOut: Array.isArray(r.leftOut) ? [...new Set(r.leftOut.filter(whole))].sort((a, b) => a - b) : [],
  };
}

/** The last member number that carries the badge: a place left out goes to the next member. */
export function lastFounding(rule: FoundingRule): number {
  let last = rule.limit;
  for (const n of [...rule.leftOut].sort((a, b) => a - b)) if (n <= last) last++;
  return last;
}

export const foundingAt = (number: number, rule: FoundingRule): boolean => rule.on && number > 0 && !rule.leftOut.includes(number) && number <= lastFounding(rule);

/** Addresses the automatic tests use, and those reserved so that nobody can own them: never a real member. */
export const isTestEmail = (email: string): boolean => /@(.+\.)?(example\.(com|net|org)|[^@]+\.(test|example|invalid)|localhost)$/i.test(email.trim());
