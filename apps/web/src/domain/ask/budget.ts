/**
 * What Ask Wonder's AI may spend (owner, 2026-12-25: "Put a threshold, a maximum threshold of $5 by default … Once the
 * searches … try to cross that threshold, it should switch to the free option"). One allowance a calendar month (India
 * time) for all members together, in US dollars. Before every call the most it could cost is set aside, and the call is
 * made only if that still fits under the limit; afterwards the amount is corrected to what the provider counted. A call
 * whose real cost isn't known keeps the whole amount set aside, so the count errs towards spending less.
 *
 * Pure rules. The document lives with the platform (`server/ai/askBudget.ts`); it holds counts, never a question or who asked.
 */
export const DEFAULT_LIMIT_USD = 5;
export const MAX_LIMIT_USD = 1000;
const DAYS_KEPT = 31;
const MONTHS_KEPT = 12;
const MICROS = 1_000_000;

export interface AskTally {
  /** Millionths of a US dollar, amounts still set aside included. */
  micros: number;
  /** Questions sent to the model for a written answer. */
  answers: number;
  /** Shorter calls that read what a typed line asks for. */
  reads: number;
  /** Questions that got the free results because AI was off or the limit was reached. */
  free: number;
}

export interface AskBudgetDoc {
  enabled: boolean;
  limitUsd: number;
  months: Record<string, AskTally>;
  days: Record<string, AskTally>;
  /** The last question was refused because it could have passed the limit. Cleared by the next one that fits (not by a short read, which can still fit). */
  stoppedAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  /** Differs on every write, so two calls made at once are never taken for the same change. */
  rev?: string;
}

export type AskCall = "answer" | "read";
/** Why no model was asked. `price`: the model's price isn't known, so its cost can't be held to a limit. */
export type AskRefusal = "off" | "limit" | "price" | "unavailable";

const none = (): AskTally => ({ micros: 0, answers: 0, reads: 0, free: 0 });
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.ceil(v) : 0);

function tallies(raw: unknown): Record<string, AskTally> {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw as Record<string, Partial<AskTally> | null>).map(([k, t]) => [k, { micros: count(t?.micros), answers: count(t?.answers), reads: count(t?.reads), free: count(t?.free) }]),
  );
}

/** A limit an admin may set: $0 (nothing is spent) to $1,000, in whole cents. Null when it isn't one. */
export function cleanLimit(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_LIMIT_USD ? Math.round(v * 100) / 100 : null;
}

export function cleanBudget(raw: unknown): AskBudgetDoc {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<AskBudgetDoc>;
  return {
    enabled: d.enabled !== false,
    limitUsd: cleanLimit(d.limitUsd) ?? DEFAULT_LIMIT_USD,
    months: tallies(d.months),
    days: tallies(d.days),
    ...(d.stoppedAt ? { stoppedAt: d.stoppedAt } : {}),
    ...(d.updatedAt ? { updatedAt: d.updatedAt } : {}),
    ...(d.updatedBy ? { updatedBy: d.updatedBy } : {}),
  };
}

/** "2026-12-25" in India, where the platform's month starts and ends. */
export const askDay = (now: Date) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const askMonth = (now: Date) => askDay(now).slice(0, 7);

const newest = (t: Record<string, AskTally>, keep: number) => Object.fromEntries(Object.entries(t).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, keep));

function add(doc: AskBudgetDoc, day: string, by: Partial<AskTally>): AskBudgetDoc {
  const plus = (t: AskTally = none()): AskTally => ({
    micros: Math.max(0, t.micros + (by.micros ?? 0)),
    answers: Math.max(0, t.answers + (by.answers ?? 0)),
    reads: Math.max(0, t.reads + (by.reads ?? 0)),
    free: t.free + (by.free ?? 0),
  });
  const month = day.slice(0, 7);
  return { ...doc, months: newest({ ...doc.months, [month]: plus(doc.months[month]) }, MONTHS_KEPT), days: newest({ ...doc.days, [day]: plus(doc.days[day]) }, DAYS_KEPT) };
}

const COUNTED: Record<AskCall, "answers" | "reads"> = { answer: "answers", read: "reads" };

/** Sets aside the most a call could cost, or says why it can't be made. */
export function holdFor(doc: AskBudgetDoc, call: AskCall, most: number, now: Date): { ok: true; doc: AskBudgetDoc; day: string } | { ok: false; why: "off" | "limit" } {
  if (!doc.enabled) return { ok: false, why: "off" };
  const day = askDay(now);
  const spent = doc.months[day.slice(0, 7)]?.micros ?? 0;
  if (spent + most > doc.limitUsd * MICROS) return { ok: false, why: "limit" };
  return { ok: true, day, doc: add(call === "answer" ? { ...doc, stoppedAt: undefined } : doc, day, { micros: most, [COUNTED[call]]: 1 }) };
}

/** Corrects what was set aside to what the call cost, on the day it was made. `null`: it was never charged, so it isn't counted. */
export function settle(doc: AskBudgetDoc, call: AskCall, day: string, held: number, cost: number | null): AskBudgetDoc {
  return add(doc, day, { micros: (cost ?? 0) - held, ...(cost === null ? { [COUNTED[call]]: -1 } : {}) });
}

/** One more question answered without AI. */
export function countFree(doc: AskBudgetDoc, why: AskRefusal, now: Date): AskBudgetDoc {
  return { ...add(doc, askDay(now), { free: 1 }), ...(why === "limit" ? { stoppedAt: doc.stoppedAt ?? now.toISOString() } : {}) };
}

/** US dollars per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
}

/**
 * The providers' own list prices, read 2026-12-25 (platform.claude.com, developers.openai.com and aistudio.google.com,
 * pricing pages). Output includes thinking. Where a price depends on the date the higher one is here (Gemini 3.6 and
 * 3.8 Flash double on 2027-01-01). A model that isn't listed is never called by Ask Wonder: add its price first.
 */
const PRICES = new Map<string, ModelPrice>(Object.entries({
  "claude-fable-5-2": { input: 8, output: 40 },
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-sonnet-5": { input: 2, output: 10 },
  "claude-sonnet-4-6": { input: 3, output: 15 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "claude-haiku-4-5": { input: 1, output: 5 },
  "gpt-6.2-sol": { input: 2, output: 10 },
  "gpt-6.1-sol": { input: 2, output: 10 },
  "gpt-6.1-terra": { input: 1, output: 5 },
  "gpt-6-sol": { input: 2, output: 10 },
  "gpt-6-luna": { input: 0.1, output: 0.5 },
  "gpt-5.4": { input: 2.5, output: 15 },
  "gpt-5.4-mini": { input: 0.75, output: 4.5 },
  "gpt-5.4-nano": { input: 0.2, output: 1.25 },
  "gpt-5-mini": { input: 0.25, output: 2 },
  "gemini-3.8-flash": { input: 1.5, output: 7.5 },
  "gemini-3.6-flash": { input: 1.5, output: 7.5 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
}));

/** A model's price, by its exact name or that name with a release date after it; undefined when it isn't known. */
export const priceOf = (model: string): ModelPrice | undefined => PRICES.get(model) ?? PRICES.get(model.replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, ""));

/** Dollars per million tokens is millionths of a dollar per token. */
export const costMicros = (p: ModelPrice, inputTokens: number, outputTokens: number) => Math.ceil(p.input * inputTokens + p.output * outputTokens);

/** The most a call can cost: a token is never shorter than a byte, and the reply stops at `maxTokens`. */
export const mostMicros = (p: ModelPrice, system: string, prompt: string, maxTokens: number) => costMicros(p, new TextEncoder().encode(system + prompt).length + 500, maxTokens);

/** What Admin → Ask Wonder AI shows. */
export interface AskAiReport {
  enabled: boolean;
  limitUsd: number;
  /** The month in force, "2026-12". */
  month: string;
  thisMonth: AskTally;
  stoppedAt?: string;
  /** Newest first; only months and days with something in them. */
  months: (AskTally & { key: string })[];
  days: (AskTally & { key: string })[];
  model?: { provider: string; name: string; price?: ModelPrice };
  updatedAt?: string;
  updatedBy?: string;
}

export function reportOf(doc: AskBudgetDoc, now: Date): Omit<AskAiReport, "model"> {
  const month = askMonth(now);
  const rows = (t: Record<string, AskTally>) => Object.entries(t).sort(([a], [b]) => (a < b ? 1 : -1)).map(([key, v]) => ({ key, ...v }));
  return {
    enabled: doc.enabled,
    limitUsd: doc.limitUsd,
    month,
    thisMonth: doc.months[month] ?? none(),
    ...(doc.stoppedAt && askMonth(new Date(doc.stoppedAt)) === month ? { stoppedAt: doc.stoppedAt } : {}),
    months: rows(doc.months),
    days: rows(doc.days),
    updatedAt: doc.updatedAt,
    updatedBy: doc.updatedBy,
  };
}
