/**
 * Stage executors that run on the server, for scheduled runs fired by the cron.
 *
 * They do the same work as the browser executors (`services/workflow/executors.ts`) against the same
 * engine, with two differences: state comes from a `TenantSnapshot` instead of Zustand, and nothing
 * sleeps for effect — a cron invocation has a wall-clock budget and no one is watching a progress bar.
 *
 * Only the stages that need no human present are here. Preparing and submitting applications require
 * the candidate's review and consent (spec §12), so a scheduled run stops at `rank` and the shortlist
 * is waiting when they next open the app.
 */
import type { StageExecutor, StageResult } from "@/domain/workflow/engine";
import { catalogKey } from "@/domain/jobs/latest";
import type { StageKey } from "@/domain/workflow/stages";
import type { CanonicalJob, Job, JobMatch, JobQuality, JobSource } from "@/domain/jobs/types";
import { computeMatch, computeQuality, deduplicate } from "@/services/jobs/matching";
import { blendAiFit, blendAiQuality, jobForAi, profileForAi, profileKey, type AiFit } from "@/domain/jobs/aiFit";
import { roleKey, searchWordsOf } from "@/services/jobs/roleScope";
import { aiRankJobs } from "@/server/ai/rank";
import { breadthEvidence, phrasingEvidence, searchRequestFor, sourceEvidence, toCanonicalJob } from "@/domain/jobslake/wonderworks";
import { MAX_VARIANTS, ruleVariants } from "@/domain/jobs/variants";
import type { SearchResponse } from "@/domain/jobslake/protocol";
import { search as jobsLakeSearch } from "@/server/jobslake/core";
import { jobsLakeFlags } from "@/server/jobslake/flags";
import type { TenantSnapshot } from "./snapshot";

/** The stages a scheduled run can complete without the candidate. Order matters: it is the run order. */
export const SERVER_STAGE_KEYS = ["profile", "search", "dedupe", "understand", "match", "quality", "rank"] as const satisfies readonly StageKey[];

export function isServerStage(key: StageKey): boolean {
  return (SERVER_STAGE_KEYS as readonly StageKey[]).includes(key);
}

export interface ServerRunOutcome {
  /** Jobs the run published to the catalog, ready for the next snapshot save. */
  jobsTouched: boolean;
}

export function createServerExecutors(snapshot: TenantSnapshot, outcome: ServerRunOutcome): Partial<Record<StageKey, StageExecutor>> {
  // Per-run working memory. Large and intermediate: never persisted, dropped when the run ends.
  const raw: Job[] = [];
  let canonical: CanonicalJob[] = [];
  let lake: SearchResponse | null = null;
  let matches: JobMatch[] = [];
  let quality: JobQuality[] = [];

  return {
    profile: async (ctx) => {
      const dna = snapshot.career.dna;
      ctx.setProgress(1, 1);
      ctx.addEvidence({ label: "Skills", value: `${dna.skills.length} skills · ${dna.skills.filter((s) => s.level >= 4).length} strong` });
      // Places, pay and level are the search's own (Refine's, for a Find search), not the Career Profile's.
      const criteria = ctx.run.config.searchCriteria;
      ctx.addEvidence({ label: "Target", value: `${criteria.levels?.length ? criteria.levels.join(", ") : "Any level"} · ${dna.industries.slice(0, 3).join(", ")}` });
      ctx.addEvidence({ label: "Locations", value: criteria.locations.join(", ") || "Anywhere" });
      return {
        provenance: "SYSTEM_DERIVED",
        data: {
          preferredLocations: criteria.locations,
          minSalary: criteria.minSalary,
          levels: criteria.levels,
          careerGoal: ctx.run.config.careerGoal || dna.careerGoal,
          seniority: dna.seniority,
          skillCount: dna.skills.length,
        },
      } satisfies StageResult;
    },

    search: async (ctx) => {
      const wanted = ctx.run.config.sourceIds;
      const sources: JobSource[] = snapshot.jobs.sources.filter((s) => s.enabled && (wanted.length ? wanted.includes(s.id) : true));
      const criteria = { query: ctx.run.config.searchCriteria.query, locations: ctx.run.config.searchCriteria.locations };
      ctx.setProgress(0, null);
      // Only through WorksLake (owner, 2026-10-17): the same core search the browser's stream uses, called
      // in-process. When it's off or fails, the run says so; it never goes to a source directly.
      if (!sources.length) ctx.fail({ category: "fatal", message: "No job sources are switched on for this schedule.", actions: ["fix_config", "stop"] });
      if (!jobsLakeFlags().jobsLakeSearchEnabled) ctx.fail({ category: "fatal", message: "WorksLake search is switched off on this deployment, so this scheduled search didn't run.", actions: ["retry", "stop"] });
      try {
        // Scheduled runs search the same broader phrasings by rule (no model call on the cron).
        const variants = ruleVariants(criteria.query).slice(0, MAX_VARIANTS);
        const { response } = await jobsLakeSearch(searchRequestFor({ ...criteria, variants }, sources.map((s) => s.id), "balanced", 500), { trigger: "search" });
        const said = phrasingEvidence(variants, []);
        if (said) ctx.addEvidence(said);
        lake = response;
      } catch (e) {
        ctx.addEvidence({ label: "WorksLake", value: "Didn't answer", tone: "warning" });
        ctx.fail({ category: "fatal", message: `WorksLake didn't answer (${e instanceof Error ? e.message : String(e)}). The next scheduled search will try again.`, actions: ["retry", "stop"] });
      }
      if (lake) {
        ctx.addEvidence({ label: "Searched with", value: `WorksLake · ${lake.metadata.sourcesPlanned} sources planned`, tone: "info" });
        for (const st of lake.sources) {
          const ev = sourceEvidence(st);
          if (ev) ctx.addEvidence(ev);
          if (st.outcome === "needs_setup") ctx.warn(`${st.sourceName} isn't configured on this deployment yet, so it was skipped.`);
          else if (st.outcome === "timeout" || st.outcome === "unavailable") ctx.warn(`${st.sourceName} is temporarily unavailable: ${st.message ?? st.outcome}`);
        }
        for (const ev of breadthEvidence(lake.metadata)) ctx.addEvidence(ev);
        canonical = lake.results.map(toCanonicalJob);
        const discovered = lake.metadata.retrieved + lake.metadata.warm;
        ctx.setProgress(discovered, discovered);
        ctx.setCounts({ discovered, sources: lake.metadata.sourcesSucceeded });
        if (!canonical.length) {
          const failed = lake.sources.filter((x) => x.outcome === "timeout" || x.outcome === "unavailable").map((x) => x.sourceName);
          // Every source failing is a failure; sources answering with nothing is an outcome (domain/jobs/readiness.ts::foundNothing).
          const allFailed = failed.length > 0 && !lake.metadata.sourcesSucceeded;
          ctx.fail({
            category: allFailed ? "recoverable" : "user_action_required",
            message: allFailed ? `Every source failed (${failed.join(", ")}). The next scheduled search will try again.` : "No jobs matched your search. Widen the query or locations in this schedule.",
            actions: ["retry", "fix_config", "stop"],
          });
        }
        return { data: { jobIds: canonical.map((j) => j.id), perSource: Object.fromEntries(lake.sources.filter((x) => x.outcome === "ok" || x.outcome === "empty").map((x) => [x.sourceId, x.retrieved])), searchedWith: "WorksLake", requestId: lake.requestId }, counts: { discovered, sources: lake.metadata.sourcesSucceeded } };
      }
      return ctx.fail({ category: "fatal", message: "WorksLake didn't answer. The next scheduled search will try again.", actions: ["retry", "stop"] });
    },

    dedupe: async (ctx) => {
      if (lake) {
        // Already merged by WorksLake, every sighting kept.
        ctx.setProgress(canonical.length, canonical.length);
        ctx.setCounts({ unique: canonical.length, duplicates: lake.metadata.duplicates });
        ctx.addEvidence({ label: "Unique opportunities", value: canonical.length.toLocaleString("en-IN"), tone: "success" });
        ctx.addEvidence({ label: "Cross-posted duplicates merged", value: lake.metadata.duplicates.toLocaleString("en-IN") });
        return { provenance: "SYSTEM_DERIVED", data: { jobIds: canonical.map((j) => j.id) }, counts: { unique: canonical.length, duplicates: lake.metadata.duplicates } };
      }
      canonical = deduplicate(raw);
      const duplicates = raw.length - canonical.length;
      ctx.setProgress(raw.length, raw.length);
      ctx.setCounts({ unique: canonical.length, duplicates });
      ctx.addEvidence({ label: "Unique opportunities", value: canonical.length.toLocaleString("en-IN"), tone: "success" });
      ctx.addEvidence({ label: "Cross-posted duplicates removed", value: duplicates.toLocaleString("en-IN") });
      return { provenance: "SYSTEM_DERIVED", data: { jobIds: canonical.map((j) => j.id) }, counts: { unique: canonical.length, duplicates } };
    },

    understand: async (ctx) => {
      let withSalary = 0;
      const seniority: Record<string, number> = {};
      for (const j of canonical) {
        if (j.salaryMax != null) withSalary++;
        seniority[j.seniority] = (seniority[j.seniority] ?? 0) + 1;
      }
      ctx.setProgress(canonical.length, canonical.length);
      ctx.setCounts({ analyzed: canonical.length });
      ctx.addEvidence({ label: "Salary disclosed", value: `${Math.round((withSalary / Math.max(1, canonical.length)) * 100)}%` });
      ctx.addEvidence({ label: "Senior+ roles", value: `${((seniority.senior ?? 0) + (seniority.lead ?? 0) + (seniority.director ?? 0)).toLocaleString("en-IN")}` });
      return { data: { analyzedIds: canonical.map((j) => j.id), seniority }, counts: { analyzed: canonical.length } };
    },

    match: async (ctx) => {
      const dna = snapshot.career.dna;
      const preferredLocations = ctx.get<string[]>("preferredLocations");
      const minSalary = ctx.get<number>("minSalary");
      const careerGoal = ctx.get<string>("careerGoal");
      const learnedSignals = snapshot.career.learnedSignals;
      // A role's search is judged on the role's words, as a typed one is on its own.
      const searchQuery = searchWordsOf(ctx.run.config);
      const role = ctx.run.config.role ? { title: ctx.run.config.role.title, query: ctx.run.config.searchCriteria.query, careerGoal: careerGoal ?? ctx.run.config.role.title } : undefined;
      matches = canonical.map((j) => computeMatch(j, { dna, preferredLocations, minSalary, levels: ctx.get<("junior" | "mid" | "senior" | "lead" | "director")[]>("levels"), careerGoal, learnedSignals, searchQuery, forRole: !!role }));
      // A model reads the leading postings against the profile; its score nudges the rules' within a band.
      const byId = new Map(canonical.map((j) => [j.id, j]));
      const top = [...matches].filter((m) => m.score >= 20).sort((a, b) => b.score - a.score).slice(0, 30).map((m) => byId.get(m.jobId)!).filter(Boolean);
      const scores = top.length ? await aiRankJobs({ profile: profileForAi(dna, role), jobs: top.map(jobForAi) }) : null;
      if (scores?.length) {
        const profile = profileKey(dna, roleKey(role));
        const at = new Date().toISOString();
        const fits: Record<string, AiFit> = Object.fromEntries(scores.map((x) => [x.id, { score: x.score, reason: x.reason, flags: x.flags, profile, at }]));
        matches = matches.map((m) => blendAiFit(m, fits[m.jobId], profile));
        snapshot.jobs.aiFits = { ...(snapshot.jobs.aiFits ?? {}), ...fits };
        ctx.addEvidence({ label: "Read by AI", value: String(scores.length), tone: "info" });
      }
      const strong = matches.filter((m) => m.fit === "strong").length;
      const worth = matches.filter((m) => m.fit === "worth_considering").length;
      ctx.setProgress(matches.length, matches.length);
      ctx.setCounts({ matched: matches.length, strong, worth_considering: worth });
      ctx.addEvidence({ label: "Strong opportunities", value: String(strong), tone: "success" });
      ctx.addEvidence({ label: "Worth considering", value: String(worth) });
      return { data: { strong, worthConsidering: worth, location: preferredLocations?.join(", ") }, counts: { matched: matches.length, strong } };
    },

    quality: async (ctx) => {
      const sources = Object.fromEntries(snapshot.jobs.sources.map((s) => [s.id, s]));
      quality = canonical.map((j) => blendAiQuality(computeQuality(j, sources), snapshot.jobs.aiFits?.[j.id]));
      const low = quality.filter((q) => q.confidence === "low").length;
      ctx.setProgress(quality.length, quality.length);
      ctx.setCounts({ checked: quality.length, low_confidence: low });
      ctx.addEvidence({ label: "Low hiring confidence", value: String(low), tone: low ? "warning" : "success" });
      return { data: { lowConfidence: low }, counts: { checked: quality.length } };
    },

    rank: async (ctx) => {
      const threshold = ctx.get<number>("minMatchThreshold") ?? ctx.run.config.minMatchThreshold;
      const qualityById = new Map(quality.map((q) => [q.jobId, q]));
      const ranked = [...matches]
        .filter((m) => m.score >= threshold && qualityById.get(m.jobId)?.confidence !== "low")
        .sort((a, b) => b.score - a.score)
        .slice(0, ctx.run.config.maxResults);
      const strong = ranked.filter((m) => m.fit === "strong");

      // Publish to the product exactly as the browser does: the catalog reflects this run.
      const role = ctx.run.config.role;
      snapshot.jobs.jobs = Object.fromEntries(canonical.map((j) => [j.id, role ? { ...j, foundAs: { id: role.id, title: role.title } } : j]));
      snapshot.jobs.order = canonical.map((j) => j.id);
      snapshot.jobs.searchedFor = catalogKey(ctx.run.config);
      for (const m of matches) snapshot.jobs.matches[m.jobId] = m;
      for (const q of quality) snapshot.jobs.quality[q.jobId] = q;
      let saved = 0;
      if (ctx.policy("save_jobs") === "run") {
        const at = new Date().toISOString();
        for (const m of strong) {
          if (!snapshot.jobs.saved[m.jobId] && !snapshot.jobs.rejected[m.jobId]) {
            snapshot.jobs.saved[m.jobId] = at;
            saved++;
          }
        }
      }
      outcome.jobsTouched = true;

      ctx.setProgress(ranked.length, ranked.length);
      ctx.setCounts({ ranked: ranked.length, strong_matches: strong.length, saved });
      ctx.addEvidence({ label: "Shortlist", value: `${ranked.length} roles above ${threshold}` });
      ctx.addEvidence({ label: "Strong on the shortlist", value: String(strong.length), tone: "success" });
      if (saved) ctx.addEvidence({ label: "Saved automatically", value: String(saved), tone: "info" });
      return { data: { rankedJobIds: ranked.map((m) => m.jobId), strongMatches: strong.length, savedCount: saved }, counts: { ranked: ranked.length, strong_matches: strong.length } };
    },
  };
}
