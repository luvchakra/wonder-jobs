/**
 * What stands between a signed-in candidate and a list of relevant jobs — computed from what they
 * already have, every time the jobs screen opens. At most one blocker is shown, the first one on the
 * ladder; everything else that weakens relevance is a note with one action. Nothing here invents a
 * value: a suggestion is always the candidate's own (their latest job title, their own location).
 */
import type { CareerDNA } from "@/domain/career/types";
import type { CareerRole } from "@/domain/career/roles";
import type { JobSource } from "@/domain/jobs/types";
import type { Workflow, WorkflowRun } from "@/domain/workflow/types";
import { historyOf } from "@/domain/career/history";
import { catalogKey } from "@/domain/jobs/latest";
import { corePhrase, defaultSearchQuery, hasTermOrSynonym, profileSearchQuery, queryTerms, SENIORITY_WORDS } from "@/services/jobs/normalize";
import { fieldTerms, GENERIC_SKILLS } from "@/services/jobs/matching";

export type ReadinessBlocker =
  /** Nothing to search with: no headline, goal, skills or work history. */
  | { kind: "profile"; hasResume: boolean; resumeFileId?: string }
  /**
   * A profile, but no role can be read from it (or only a level, from the headline). `suggested` is their
   * latest job title.
   */
  | { kind: "role"; suggested?: string }
  /** No job source can be searched on this deployment. */
  | { kind: "sources"; needsSetup: string[]; off: string[] };

export type RelevanceNote =
  /** A saved scheduled search looks for something outside the candidate's field (e.g. a query saved before the profile changed). */
  | { kind: "stale_schedule"; workflowId: string; name: string; query: string; suggested: string }
  /** Every skill in the profile is one most roles share, so matching can't tell their field apart. */
  | { kind: "generic_skills"; skills: string[]; resumeFileId?: string }
  /** A role whose search is only a level ("senior director") — it would match every field. */
  | { kind: "role_without_field"; roleId: string; title: string }
  /** No preferred location: nearby jobs can't be ranked above far ones. `suggested` is the candidate's own location, when known. */
  | { kind: "no_location"; suggested?: string };

export interface Readiness {
  blocker?: ReadinessBlocker;
  /** What the boards are asked for (empty when blocked on profile/role). */
  query: string;
  locations: string[];
  /** The words that name the candidate's field — what matching looks for. */
  field: string[];
  notes: RelevanceNote[];
}

export interface ReadinessInput {
  dna: CareerDNA;
  roles: CareerRole[];
  sources: JobSource[];
  /** The candidate's uploaded résumé ids, base first. */
  resumeFileIds: string[];
  /** Workflows behind the candidate's scheduled searches. */
  scheduledWorkflows: Workflow[];
}

const hasProfile = (dna: CareerDNA) => !!(dna.headline.trim() || dna.careerGoal.trim() || dna.skills.length || historyOf(dna).experience.length);

/** A query is only a level when, without seniority words, nothing is left ("senior director"). */
export const onlyLevel = (query: string) => queryTerms(query).length > 0 && queryTerms(query).every((t) => SENIORITY_WORDS.has(t));

export function jobsReadiness(input: ReadinessInput): Readiness {
  const { dna } = input;
  const field = fieldTerms(dna.headline, dna.careerGoal);
  const query = profileSearchQuery(dna);
  const locations = dna.preferredLocations;
  const notes: RelevanceNote[] = [];

  let blocker: ReadinessBlocker | undefined;
  const usable = input.sources.filter((s) => s.integrated && s.enabled && s.available !== false);
  if (!hasProfile(dna)) blocker = { kind: "profile", hasResume: input.resumeFileIds.length > 0, resumeFileId: input.resumeFileIds[0] };
  // A role the candidate wants is searched as they wrote it, even a level alone ("director", owner 2026-10-24):
  // matches to their profile still rank first. Only a level read from the headline, with nothing wanted, asks.
  // No role wanted is not a blocker: the search runs without words and shows the latest listings, ranked by fit.
  else if (!usable.length)
    blocker = { kind: "sources", needsSetup: input.sources.filter((s) => s.integrated && s.available === false).map((s) => s.name), off: input.sources.filter((s) => s.integrated && !s.enabled && s.available !== false).map((s) => s.name) };

  if (!blocker) {
    // Saved searches that look outside the field (the reported case: "product manager" for an IAM director).
    for (const wf of input.scheduledWorkflows) {
      const q = wf.config.searchCriteria.query;
      if (wf.config.role || !q.trim() || q.trim().toLowerCase() === query.toLowerCase()) continue;
      const core = queryTerms(corePhrase(q));
      if (field.length && core.length && !core.some((t) => field.some((f) => t === f || hasTermOrSynonym(t, f) || hasTermOrSynonym(f, t)))) notes.push({ kind: "stale_schedule", workflowId: wf.id, name: wf.name, query: q, suggested: query });
    }
    const specific = dna.skills.filter((s) => !GENERIC_SKILLS.has(s.name.toLowerCase()));
    if (dna.skills.length && specific.length < Math.min(3, dna.skills.length)) notes.push({ kind: "generic_skills", skills: dna.skills.slice(0, 5).map((s) => s.name), resumeFileId: input.resumeFileIds[0] });
    for (const r of input.roles) if (!r.query.trim() && onlyLevel(defaultSearchQuery({ headline: r.title, careerGoal: r.goal }))) notes.push({ kind: "role_without_field", roleId: r.id, title: r.title });
    if (!locations.length) notes.push({ kind: "no_location", suggested: historyOf(dna).contact.location?.trim() || undefined });
  }
  return { blocker, query: blocker?.kind === "profile" || blocker?.kind === "role" ? "" : query, locations, field, notes };
}

/**
 * The step to show in place of the list, if any. An empty profile asks for a CV only while there is nothing to show:
 * words searched without a profile ("See similar jobs" on a shared job, Ask Wonder) still show their jobs.
 */
export function blockerInPlaceOfList(p: { blocker?: ReadinessBlocker; searching: boolean; listed: number; /** Opened to search for words whose outcome (nothing yet, or nothing found) the list itself says. */ awaitingWords: boolean }): ReadinessBlocker | undefined {
  if (p.blocker?.kind === "profile" && (p.searching || p.listed > 0 || p.awaitingWords)) return undefined;
  return p.blocker;
}

/* ------------------------------------------------------------ auto-search */

const SEARCH_STAGES = new Set(["search"]);

export type AutoSearchDecision = { run: true; reason: "first" } | { run: false; reason: "blocked" | "active" | "searched" | "signed_out" };

/** The most recent run that searched for jobs. */
export function latestSearchRun(runs: WorkflowRun[]): WorkflowRun | undefined {
  return runs.filter((r) => r.stages.some((s) => SEARCH_STAGES.has(s.key))).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/**
 * Whether the automatic wider search after `runId` found nothing may still start: only while that search is
 * still the latest and none is running. The candidate's own newer search always wins over it.
 */
export function mayWidenAfter(runs: WorkflowRun[], runId: string, searching: boolean): boolean {
  return !searching && latestSearchRun(runs)?.id === runId;
}

/**
 * The search behind the jobs on screen (`searchedFor`: the typed words behind the catalog, "" for the
 * profile's own search). Normally the latest search; but once typed words are cleared and the profile's
 * results come back, it's the profile search that found them — so what the screen says it searched stays true.
 */
export function catalogSearchRun(runs: WorkflowRun[], searchedFor: string): WorkflowRun | undefined {
  // A search the candidate stopped put its list back as it was: it isn't behind what's shown.
  const latest = latestSearchRun(runs.filter((r) => r.status !== "STOPPED" && r.status !== "STOPPING")) ?? latestSearchRun(runs);
  if (!latest || (latest.status !== "COMPLETED" && latest.status !== "COMPLETED_WITH_WARNINGS")) return latest;
  const typed = (r: WorkflowRun) => catalogKey(r.config);
  const want = searchedFor.trim();
  if (typed(latest) === want) return latest;
  return latestSearchRun(runs.filter((r) => typed(r) === want)) ?? latest;
}

/**
 * Whether opening the jobs screen should search now, without a button (owner, 2026-10-19): only for an
 * account that has never searched. Otherwise opening shows the last search's results as they are — a
 * changed profile, an empty list or old results wait for the candidate's Search (Back to Find after a
 * Career Profile change asks for one itself), so opening the app never starts a search on its own.
 */
export function autoSearchDecision(p: { readiness: Readiness; mode: "user" | "local"; activeRun: boolean; last?: WorkflowRun }): AutoSearchDecision {
  if (p.mode !== "user") return { run: false, reason: "signed_out" };
  if (p.readiness.blocker) return { run: false, reason: "blocked" };
  if (p.activeRun) return { run: false, reason: "active" };
  if (p.last) return { run: false, reason: "searched" };
  return { run: true, reason: "first" };
}

/* ------------------------------------------------------------- widening */

/**
 * When a search found nothing, the next wider one and what was let go, in order: the location, then
 * the level words. Null when there's nothing left to widen — the empty state then says so.
 */
export function widenSearch(query: string, locations: string[]): { query: string; locations: string[]; dropped: string } | null {
  if (locations.length) return { query, locations: [], dropped: `the location (${locations.join(", ")})` };
  const core = corePhrase(query);
  if (core && core !== queryTerms(query).join(" ")) return { query: core, locations: [], dropped: "the level words" };
  return null;
}

/** Words a wider search may use: the candidate's own profile and what they searched — never a role they didn't name. */
export function profileVocabulary(dna: Pick<CareerDNA, "careerGoal" | "headline" | "skills" | "history">, query: string): Set<string> {
  const text = [dna.careerGoal, dna.headline, query, ...dna.skills.map((s) => s.name), ...historyOf(dna).experience.map((e) => e.title)].join(" ");
  return new Set(queryTerms(text, 1000));
}

/**
 * A model's wider query for a search that found nothing, kept only if it differs from the query and every
 * word of it is already the candidate's own (profile or search). Otherwise null and the rules widen instead.
 */
export function checkedWiderQuery(proposal: string | null | undefined, query: string, vocabulary: Set<string>): string | null {
  const q = proposal?.trim().replace(/\s+/g, " ") ?? "";
  if (!q || q.length > 80) return null;
  const terms = queryTerms(q, 20);
  if (!terms.length || !terms.every((t) => vocabulary.has(t))) return null;
  if (terms.join(" ") === queryTerms(query, 20).join(" ")) return null;
  return q;
}

/** Stages of a search-only run: the jobs, matched and ranked — applications are prepared later, from a job. */
export const SEARCH_ONLY_STAGES = ["profile", "search", "dedupe", "match", "quality", "rank"] as const;

/** A search that ran but no source listed anything for: an outcome to say plainly, not a failure. */
export const foundNothing = (run: WorkflowRun | undefined) => run?.status === "FAILED" && run.error?.category === "user_action_required" && /^No jobs matched/.test(run.error.message);

/** What an empty list says for the search behind it: "No jobs yet" only where no search has found, or been cut off from, any. */
export function emptyListCopy(run: WorkflowRun | undefined): { title: string; action: string } {
  if (run?.status === "FAILED" || run?.status === "STOPPED") return { title: "Your last search didn’t finish", action: "Search again" };
  if (run && (run.summary.jobsRetained || run.summary.jobsDiscovered) > 0) return { title: "The jobs your last search found aren’t listed here any more", action: "Search again" };
  return { title: "No jobs yet", action: "Search now" };
}
