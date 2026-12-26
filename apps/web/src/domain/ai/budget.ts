/**
 * What WonderWorks AI (the platform's own key) may spend (owner, 2026-12-25: "a maximum threshold of $5 by default … Once
 * the searches … try to cross that threshold, it should switch to the free option … no extra money is spent"). One
 * allowance a calendar month (India time) for all features and all members together, in US dollars, except a feature with
 * `ownLimitUsd`, which has an allowance of its own beside it. Before every call
 * the most it could cost is set aside, and the call is made only if that still fits under the limit; afterwards the
 * amount is corrected to what the provider counted. A call whose real cost isn't known keeps the whole amount set aside,
 * so the count errs towards spending less. A member's own key never counts: they pay for it themselves.
 *
 * Pure rules. The document lives with the platform (`server/ai/budget.ts`); it holds amounts and counts, never what was
 * asked or who asked. Every call goes through `server/ai/platformCall.ts`.
 */
export const DEFAULT_LIMIT_USD = 5;
export const MAX_LIMIT_USD = 1000;
const DAYS_KEPT = 31;
const MONTHS_KEPT = 12;
const MICROS = 1_000_000;

/**
 * Every feature that may use the platform's key. A new one adds its line here, which gives it its row and switch in
 * Admin → AI usage. `without`: what happens instead when it's off or the limit is reached; there must always be something.
 * `ownLimitUsd`: it has its own monthly limit, starting at this, and never spends the shared one.
 */
export const AI_FEATURES = {
  ask_wonder: { label: "Ask Wonder", without: "Help answers, courses and searches" },
  drafts: { label: "Drafts (résumés, letters, answers)", without: "Template drafts" },
  practice: { label: "Interview practice", without: "Only with a member's own AI key" },
  translate: { label: "Translating listings", without: "Only with a member's own AI key" },
  resume: { label: "Reading and checking résumés", without: "Wonder's own rules" },
  job_match: { label: "Job matching and search words", without: "Wonder's own rules" },
  form_match: { label: "Matching form questions", without: "Wonder's own rules" },
  suggestions: { label: "Course and community suggestions", without: "Matching by words" },
  share: { label: "Share summaries", without: "The listing's own words" },
  help: { label: "Help assistant", without: "The guide's own answers" },
  // Owner, 2026-12-25: "up to $5 a month, counted separately from Ask Wonder".
  portfolio: { label: "Portfolio writing", without: "A version without AI", ownLimitUsd: 5 },
  activity_email: { label: "Tips in activity emails", without: "Wonder's own tips" },
  source_insights: { label: "Source suggestions (admin)", without: "Rule-based suggestions" },
} as const satisfies Record<string, { label: string; without: string; ownLimitUsd?: number }>;
export type AiFeature = keyof typeof AI_FEATURES;
export const AI_FEATURE_IDS = Object.keys(AI_FEATURES) as AiFeature[];
/** The limit a feature with its own allowance starts at; undefined for one that shares. */
const ownDefault = (f: AiFeature): number | undefined => (AI_FEATURES[f] as { ownLimitUsd?: number }).ownLimitUsd;
/** Which allowance a feature spends: the one they share, or its own. */
export type Allowance = AiFeature | "shared";
const allowanceOf = (f: AiFeature): Allowance => (ownDefault(f) === undefined ? "shared" : f);
export const isAiFeature = (v: unknown): v is AiFeature => typeof v === "string" && Object.hasOwn(AI_FEATURES, v);

export interface AiTally {
  /** Millionths of a US dollar, amounts still set aside included. */
  micros: number;
  /** Requests sent to the model. */
  calls: number;
  /** Requests done without AI because it was off or the limit was reached. */
  free: number;
}
/** `shared`: what the features without a limit of their own cost (the WonderApps dashboard reads it: migration 0069). */
export type AiMonth = AiTally & { shared: number; features: Partial<Record<AiFeature, AiTally>> };

export interface AiBudgetDoc {
  enabled: boolean;
  /** Features turned off on their own. */
  off: AiFeature[];
  /** The shared limit. */
  limitUsd: number;
  /** An admin's limits for features that have their own. */
  limits: Partial<Record<AiFeature, number>>;
  months: Record<string, AiMonth>;
  days: Record<string, AiTally>;
  /** Allowances that refused a request because it could have passed the limit: since when, and what it needed. Cleared when it would fit again or the limit changes. */
  stopped: Partial<Record<Allowance, { at: string; needs: number }>>;
  /** The month and limit admins were last emailed about, by allowance, so each is told once. */
  alerted: Partial<Record<Allowance, string>>;
  updatedAt?: string;
  updatedBy?: string;
  /** Which shape the document has; one without it is Ask Wonder's alone (WJ-1560). */
  v: 2;
  /** Differs on every write, so two calls made at once are never taken for the same change. */
  rev?: string;
}

/** Why no model was asked. `price`: the model's price isn't known, so its cost can't be held to a limit. `no_key`: none is set. */
export type AiRefusal = "off" | "limit" | "price" | "unavailable" | "no_key";

const none = (): AiTally => ({ micros: 0, calls: 0, free: 0 });
const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.ceil(v) : 0);
type RawTally = Partial<AiTally> & { answers?: number; reads?: number; features?: Record<string, RawTally> };
const tally = (t: RawTally | null | undefined): AiTally => ({ micros: count(t?.micros), calls: count(t?.calls) + count(t?.answers) + count(t?.reads), free: count(t?.free) });
const entries = (raw: unknown) => (raw && typeof raw === "object" ? Object.entries(raw as Record<string, RawTally | null>) : []);

/** A limit an admin may set: $0 (nothing is spent) to $1,000, in whole cents. Null when it isn't one. */
export function cleanLimit(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= MAX_LIMIT_USD ? Math.round(v * 100) / 100 : null;
}

export function cleanBudget(raw: unknown): AiBudgetDoc {
  const d = (raw && typeof raw === "object" ? raw : {}) as Omit<Partial<AiBudgetDoc>, "v"> & { v?: number };
  // Before every feature was counted, the switch and the amounts were Ask Wonder's.
  const old = !!raw && d.v !== 2;
  const month = (t: RawTally | null): AiMonth => ({
    ...tally(t),
    shared: count(old ? t?.micros : (t as { shared?: number } | null)?.shared),
    features: old ? { ask_wonder: tally(t) } : Object.fromEntries(entries(t?.features).filter(([k]) => isAiFeature(k)).map(([k, f]) => [k, tally(f)])),
  });
  return {
    enabled: old || d.enabled !== false,
    off: old ? (d.enabled === false ? ["ask_wonder"] : []) : Array.isArray(d.off) ? d.off.filter(isAiFeature) : [],
    limitUsd: cleanLimit(d.limitUsd) ?? DEFAULT_LIMIT_USD,
    limits: Object.fromEntries(Object.entries(d.limits ?? {}).filter(([k, v]) => isAiFeature(k) && ownDefault(k) !== undefined && cleanLimit(v) !== null)),
    months: Object.fromEntries(entries(d.months).map(([k, t]) => [k, month(t)])),
    days: Object.fromEntries(entries(d.days).map(([k, t]) => [k, tally(t)])),
    stopped: { ...d.stopped },
    alerted: { ...d.alerted },
    ...(d.updatedAt ? { updatedAt: d.updatedAt } : {}),
    ...(d.updatedBy ? { updatedBy: d.updatedBy } : {}),
    v: 2,
  };
}

/** "2026-12-25" in India, where the platform's month starts and ends. */
export const aiDay = (now: Date) => new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
export const aiMonth = (now: Date) => aiDay(now).slice(0, 7);

const newest = <T>(t: Record<string, T>, keep: number) => Object.fromEntries(Object.entries(t).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, keep));
const plus = (t: AiTally = none(), by: Partial<AiTally>): AiTally => ({ micros: Math.max(0, t.micros + (by.micros ?? 0)), calls: Math.max(0, t.calls + (by.calls ?? 0)), free: t.free + (by.free ?? 0) });

function add(doc: AiBudgetDoc, feature: AiFeature, day: string, by: Partial<AiTally>): AiBudgetDoc {
  const key = day.slice(0, 7);
  const m = doc.months[key];
  const month: AiMonth = { ...plus(m, by), shared: Math.max(0, (m?.shared ?? 0) + (allowanceOf(feature) === "shared" ? (by.micros ?? 0) : 0)), features: { ...m?.features, [feature]: plus(m?.features[feature], by) } };
  return { ...doc, months: newest({ ...doc.months, [key]: month }, MONTHS_KEPT), days: newest({ ...doc.days, [day]: plus(doc.days[day], by) }, DAYS_KEPT) };
}

const limitOf = (doc: AiBudgetDoc, a: Allowance) => (a === "shared" ? doc.limitUsd : (doc.limits[a] ?? ownDefault(a) ?? 0));
const spentOf = (doc: AiBudgetDoc, a: Allowance, month: string) => (a === "shared" ? doc.months[month]?.shared : doc.months[month]?.features[a]?.micros) ?? 0;

/** What admins are told when an allowance runs out. */
export interface AiLimitAlert {
  allowance: Allowance;
  spentMicros: number;
  limitUsd: number;
}

type Held = { ok: true; doc: AiBudgetDoc; day: string } | { ok: false; doc: AiBudgetDoc; why: "off" | "limit"; alert?: AiLimitAlert };

/** Sets aside the most a call could cost; or says why it can't be made, and counts it as done without AI. `alert`: the first refusal under this limit this month. */
export function holdFor(doc: AiBudgetDoc, feature: AiFeature, most: number, now: Date): Held {
  const day = aiDay(now);
  const month = day.slice(0, 7);
  const without = () => add(doc, feature, day, { free: 1 });
  if (!doc.enabled || doc.off.includes(feature)) return { ok: false, why: "off", doc: without() };
  const a = allowanceOf(feature);
  const limitUsd = limitOf(doc, a);
  const spentMicros = spentOf(doc, a, month);
  if (spentMicros + most <= limitUsd * MICROS) return { ok: true, day, doc: add(doc, feature, day, { micros: most, calls: 1 }) };
  const since = doc.stopped[a];
  const told = `${month}:${limitUsd}`;
  // A limit of $0 is an admin's own way of turning it off: nothing to tell them.
  const alert = limitUsd > 0 && doc.alerted[a] !== told;
  return {
    ok: false,
    why: "limit",
    doc: {
      ...without(),
      stopped: { ...doc.stopped, [a]: { at: since && aiMonth(new Date(since.at)) === month ? since.at : now.toISOString(), needs: most } },
      alerted: alert ? { ...doc.alerted, [a]: told } : doc.alerted,
    },
    ...(alert ? { alert: { allowance: a, spentMicros, limitUsd } } : {}),
  };
}

/** Corrects what was set aside to what the call cost, on the day it was made. `null`: it was never charged, so it isn't counted. */
export function settle(doc: AiBudgetDoc, feature: AiFeature, day: string, held: number, cost: number | null): AiBudgetDoc {
  const next = add(doc, feature, day, { micros: (cost ?? 0) - held, ...(cost === null ? { calls: -1 } : {}) });
  const a = allowanceOf(feature);
  const stop = next.stopped[a];
  // Many calls at once can set aside more than they cost: the limit wasn't reached if the request refused then fits now.
  if (!stop || spentOf(next, a, day.slice(0, 7)) + stop.needs > limitOf(next, a) * MICROS) return next;
  return { ...next, stopped: { ...next.stopped, [a]: undefined } };
}

export interface AiBudgetChange {
  enabled?: boolean;
  limitUsd?: number;
  feature?: { id: AiFeature; on?: boolean; limitUsd?: number };
}

/** An admin's change. A new limit starts afresh: what was refused under the old one no longer says anything. */
export function changed(doc: AiBudgetDoc, to: AiBudgetChange): AiBudgetDoc {
  const next: AiBudgetDoc = { ...doc, enabled: to.enabled ?? doc.enabled, stopped: { ...doc.stopped } };
  if (to.limitUsd !== undefined) {
    next.limitUsd = to.limitUsd;
    delete next.stopped.shared;
  }
  const f = to.feature;
  if (f?.on !== undefined) next.off = [...doc.off.filter((x) => x !== f.id), ...(f.on ? [] : [f.id])];
  if (f?.limitUsd !== undefined && ownDefault(f.id) !== undefined) {
    next.limits = { ...doc.limits, [f.id]: f.limitUsd };
    delete next.stopped[f.id];
  }
  return next;
}

/** Whether an admin can give this feature a limit: only one that has its own. */
export const hasOwnLimit = (f: AiFeature) => ownDefault(f) !== undefined;

/** US dollars per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
}

/**
 * The providers' own list prices, read 2026-12-25 (platform.claude.com, developers.openai.com and aistudio.google.com,
 * pricing pages). Output includes thinking. Where a price depends on the date the higher one is here (Gemini 3.6 and
 * 3.8 Flash double on 2027-01-01). A model that isn't listed is never called: add its price first.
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

/** What Admin → AI usage shows. */
export interface AiReport {
  enabled: boolean;
  limitUsd: number;
  /** The month in force, "2026-12". */
  month: string;
  /** What the shared limit is measured against. */
  sharedMicros: number;
  stoppedAt?: string;
  /** Every feature, the costliest first. `limitUsd` only for one with its own limit. */
  features: (AiTally & { id: AiFeature; on: boolean; limitUsd?: number; stoppedAt?: string })[];
  /** Newest first; only months and days with something in them. */
  months: (AiTally & { key: string })[];
  days: (AiTally & { key: string })[];
  model?: { provider: string; name: string; price?: ModelPrice };
  updatedAt?: string;
  updatedBy?: string;
}

export function reportOf(doc: AiBudgetDoc, now: Date): Omit<AiReport, "model"> {
  const month = aiMonth(now);
  const rows = (t: Record<string, AiTally>) => Object.entries(t).sort(([a], [b]) => (a < b ? 1 : -1)).map(([key, v]) => ({ key, micros: v.micros, calls: v.calls, free: v.free }));
  const spent = doc.months[month];
  const stoppedAt = (a: Allowance) => {
    const at = doc.stopped[a]?.at;
    return at && aiMonth(new Date(at)) === month ? { stoppedAt: at } : {};
  };
  return {
    enabled: doc.enabled,
    limitUsd: doc.limitUsd,
    month,
    sharedMicros: spentOf(doc, "shared", month),
    ...stoppedAt("shared"),
    features: AI_FEATURE_IDS.map((id) => ({ id, on: !doc.off.includes(id), ...(spent?.features[id] ?? none()), ...(hasOwnLimit(id) ? { limitUsd: limitOf(doc, id), ...stoppedAt(id) } : {}) })).sort((a, b) => b.micros - a.micros),
    months: rows(doc.months),
    days: rows(doc.days),
    updatedAt: doc.updatedAt,
    updatedBy: doc.updatedBy,
  };
}
