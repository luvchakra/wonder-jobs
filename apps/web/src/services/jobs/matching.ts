/**
 * WonderWorks AI matching + job-quality heuristics. Deterministic, explainable,
 * and honest about uncertainty: scores are presented with fit labels, quality
 * with confidence language and evidence (spec §13–15).
 */
import type { CareerDNA } from "@/domain/career/types";
import type { AlignmentReason, CanonicalJob, FitLabel, HiringConfidence, Job, JobMatch, JobQuality, JobQualitySignal, JobSource } from "@/domain/jobs/types";
import { hashKey } from "@/lib/ids";
import { hasTermOrSynonym, INDUSTRY_WORDS, levelOfQuery, placeNamed, queryTerms, remoteOpenTo, SENIORITY_WORDS, strictPlaces, stripHeadlineLabel, stripSelfReference, worldwideRemote } from "./normalize";
import { relevance } from "./relevance";
import { learnedRankingEffect, type LearnedSignal } from "@/domain/career/learning";
import { targetLevel } from "@/domain/jobs/profileRefine";

const DAY = 86_400_000;
const memo = new Map<string, RegExp>();
/** Whole-word, case-insensitive mention of a skill in posting text ("Go" never matches "Google"); `text` lower-cased. */
export function mentions(text: string, skill: string) {
  let re = memo.get(skill);
  if (!re) {
    const esc = (v: string) => v.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/\s+/g, "\\s+");
    const forms = [esc(skill)];
    // Distinctive stems catch the usual inflections: "Roadmapping" → roadmap, "Stakeholder Management" → stakeholder,
    // "A/B Testing" → a/b test, "Analytics" → analytic. Short or generic words must match exactly.
    for (const word of skill.toLowerCase().split(/[\s/-]+/)) {
      const stem = word.replace(/(ping|ing|ment|ments|ies|es|s)$/, "");
      if (stem.length >= 6 && !GENERIC_STEMS.has(stem)) forms.push(`${esc(stem)}[a-z]*`);
    }
    if (/^a\/b test/i.test(skill)) forms.push("a\\/b[- ]test[a-z]*", "ab[- ]test[a-z]*", "experiment[a-z]*");
    re = new RegExp(`(^|[^a-z0-9+#.])(${forms.join("|")})(?![a-z0-9+#])`);
    memo.set(skill, re);
  }
  return re.test(text);
}
/**
 * Skills so common across roles that sharing them says little about fit: a product manager and an
 * identity director both list "Strategy", "Roadmap", "Platform" and "AI". They count, at a lower weight,
 * so a posting in another field can't look like a match on them alone.
 */
export const GENERIC_SKILLS = new Set(["ai", "strategy", "platform", "onboarding", "automation", "risk", "compliance", "security", "roadmap", "roadmapping", "analytics", "metrics", "kpis", "okrs", "agile", "scrum", "jira", "apis", "rest", "growth", "mobile", "saas", "b2b", "b2c", "operations", "content", "brand", "testing", "leadership", "team leadership", "communication", "mentoring", "negotiation", "presentation", "consulting", "project management", "program management", "programme management", "stakeholder management", "excel", "governance", "audit", "hiring", "prioritization", "business case", "customer journey", "retention", "pricing"]);
const GENERIC_STEMS = new Set(["manage", "product", "busines", "customer", "servic", "system", "engineer", "develop", "design", "market", "operat", "strateg", "communic", "leadersh", "project", "program", "technic", "solution", "platform", "applic", "process", "support", "quality", "researc", "analysi"]);
/** One shared formatter: `toLocaleString` re-creates one per call, which dominated catalog load time. */
const OBSERVED_AT = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const SENIORITY_RANK = { junior: 0, mid: 1, senior: 2, lead: 3, director: 4 } as const;

export function canonicalKey(job: Pick<Job, "title" | "company" | "location">) {
  const norm = (s: string) => s.toLowerCase().replace(/\bsr\.?\b/g, "senior").replace(/[^a-z0-9]+/g, " ").trim();
  return hashKey(`${norm(job.title)}|${norm(job.company)}|${norm(job.location)}`);
}

/** Collapse raw postings into canonical roles; returns canonical jobs in first-seen order. */
export function deduplicate(jobs: Job[]): CanonicalJob[] {
  const byKey = new Map<string, CanonicalJob>();
  for (const j of jobs) {
    const key = canonicalKey(j);
    const existing = byKey.get(key);
    if (existing) {
      if (!existing.sourceIds.includes(j.sourceId)) existing.sourceIds.push(j.sourceId);
      existing.duplicateOf.push(j.id);
      if (j.observedAt > existing.observedAt) existing.observedAt = j.observedAt;
      continue;
    }
    const { sourceId, externalId: _ext, ...rest } = j;
    void _ext;
    byKey.set(key, { ...rest, canonicalKey: key, sourceIds: [sourceId], duplicateOf: [] });
  }
  return [...byKey.values()];
}

export function fitLabel(score: number): FitLabel {
  if (score >= 82) return "strong";
  if (score >= 68) return "worth_considering";
  if (score >= 55) return "stretch";
  return "low_fit";
}

export interface MatchContext {
  dna: CareerDNA;
  /** Overrides resolved by the workflow (user values win). */
  preferredLocations?: string[];
  minSalary?: number;
  careerGoal?: string;
  /** Active "not for me" learning signals (spec: rejections must actually influence future ranking). */
  learnedSignals?: LearnedSignal[];
  /**
   * What the candidate typed, when this is their own search rather than their profile's. The posting is then
   * judged on answering it — "psychology" for someone whose headline is IAM — and the profile still scores
   * skills, level, place and pay.
   */
  searchQuery?: string;
  /** A role's search (searchQuery is its words): a role has no industries of its own, so the profile's aren't weighed. */
  forRole?: boolean;
  /** Refine's Level for the search (Refine is the one place for level): the job is judged against the nearest one. */
  levels?: Job["seniority"][];
}

/** Field words so widespread ("AI", "digital", "data") that on their own they don't place a posting in the candidate's field. */
const FIELD_WEAK = new Set(["ai", "digital", "data", "cloud", "technology", "software", "online", "business", "enterprise", "global", "solutions", "services"]);
const FIELD_STOP = new Set(["roles", "role", "find", "with", "companies", "tech", "jobs", "job", "transformation", "leadership", "management", "senior", "level", "experienced", "professional", "target"]);
const fieldMemo = new Map<string, string[]>();
/** The words that name what the candidate does, from their headline and goal: "Target: Senior Director / SVP — IAM & AI Transformation" → iam, ai, digital, identity, … */
export function fieldTerms(headline: string, goal: string): string[] {
  const key = `${headline}\n${goal}`;
  let out = fieldMemo.get(key);
  if (!out) {
    out = [...new Set([...queryTerms(stripHeadlineLabel(headline), 40), ...queryTerms(stripSelfReference(goal), 40)])].filter((t) => !SENIORITY_WORDS.has(t) && !INDUSTRY_WORDS.has(t) && !FIELD_STOP.has(t) && t.length > 1).slice(0, 10);
    fieldMemo.set(key, out);
  }
  return out;
}

export function computeMatch(job: CanonicalJob | Job, ctx: MatchContext, now = Date.now()): JobMatch {
  const { dna } = ctx;
  const goal = (ctx.careerGoal ?? dna.careerGoal).toLowerCase();
  const locations = (ctx.preferredLocations ?? dna.preferredLocations).map((l) => l.toLowerCase());
  // Refine's Salary only (owner, 2026-11-28: Refine is the one place for pay); none picked is no minimum.
  const minSalary = ctx.minSalary;

  // the candidate's field: is this posting the kind of role they're after? Field terms come from their
  // headline, goal and the search's goal (seniority and industry words aside — scored separately) and are
  // looked for as whole words or known spellings ("iam" ↔ "identity and access management"), first in the
  // title, then in the posting's tags, skills and requirements, then anywhere in the description.
  const title = job.title.toLowerCase();
  const typed = ctx.searchQuery?.trim() ? relevance(job, ctx.searchQuery) : null;
  const field = typed ? queryTerms(ctx.searchQuery!, 10).filter((t) => !SENIORITY_WORDS.has(t) && !INDUSTRY_WORDS.has(t)) : fieldTerms(dna.headline, goal);
  const strongField = field.some((w) => !FIELD_WEAK.has(w));
  const head = `${(job.tags ?? []).join(" ")} ${(job.skills ?? []).join(" ")} ${(job.requirements ?? []).join(" ")}`;
  // A weak word ("AI") counts only alongside a stronger one ("identity") in the same place.
  const found = (text: string) => {
    const hits = field.filter((w) => hasTermOrSynonym(text, w));
    return hits.some((w) => !FIELD_WEAK.has(w)) || (!strongField && hits.length) ? hits : [];
  };
  const inTitle = found(title);
  const inHead = inTitle.length ? [] : found(head);
  const inBody = inTitle.length || inHead.length ? [] : found(job.description ?? "");
  const goalScore = typed ? Math.max(0.15, typed.score) : !field.length ? 0.6 : inTitle.length ? Math.min(1, 0.7 + 0.15 * inTitle.length) : inHead.length ? 0.55 : inBody.length ? 0.4 : 0.15;

  // skills: how much of what the candidate has does the role ask for, and how much of what the role asks for
  // does the candidate have. Both are read from the posting's own text, not only its tag list, and the
  // denominators are capped so a posting that name-drops twenty tools can't bury a genuine fit.
  const mine = new Map(dna.skills.map((s) => [s.name.toLowerCase(), s.level]));
  const text = `${job.title} ${job.skills.join(" ")} ${job.requirements.join(" ")} ${job.description}`.toLowerCase();
  const overlap = dna.skills.filter((s) => job.skills.some((j) => j.toLowerCase() === s.name.toLowerCase()) || mentions(text, s.name)).map((s) => s.name);
  // A shared generic skill counts in full when the posting is in the candidate's field, 0.4 otherwise;
  // specific ones (a tool, a platform, a discipline) always count in full.
  const genericWeight = !field.length || inTitle.length ? 1 : 0.4;
  const weightOf = (name: string) => (GENERIC_SKILLS.has(name.toLowerCase()) ? genericWeight : 1);
  const effective = overlap.reduce((n, name) => n + weightOf(name), 0);
  const weighted = overlap.reduce((n, name) => n + (mine.get(name.toLowerCase())! / 5) * weightOf(name), 0);
  const skillScore = !dna.skills.length
    ? 0.5
    : Math.min(1, 0.5 * (weighted / Math.min(Math.max(job.skills.length, 3), 6)) + 0.5 * (effective / Math.min(dna.skills.length, 6)) + (effective >= 4 ? 0.08 : 0));

  // seniority: against the level the search names ("senior director …"), else Refine's Level, else your Current
  // role's level; none of them is no preference (owner, 2026-11-28: Refine is the one place for level).
  const target = targetLevel(job, (typed && levelOfQuery(ctx.searchQuery!)) || undefined, ctx.levels, levelOfQuery(dna.headline ?? ""));
  const delta = target ? SENIORITY_RANK[job.seniority] - SENIORITY_RANK[target.level] : 0;
  const seniorityScore = !target ? 0.8 : delta === 0 ? 1 : delta === 1 ? 0.8 : delta === -1 ? 0.65 : delta > 1 ? 0.35 : 0.3;
  const levelWord = target?.from === "current_role" ? "your current role" : target?.from === "refine" ? "the level you picked" : "the level you searched for";

  // industry
  const industryScore = ctx.forRole ? 0.7 : dna.industries.some((i) => i.toLowerCase() === job.industry.toLowerCase()) ? 1 : 0.55;

  // location
  const jl = job.location.toLowerCase();
  const openTo = remoteOpenTo(job, locations);
  // A worldwide remote posting isn't in a chosen country or city (owner, 2026-11-28): no "Remote friendly" for it there.
  const anywhereOnly = strictPlaces(locations) && worldwideRemote(job);
  const locationScore =
    job.workMode === "remote"
      ? openTo === false || anywhereOnly
        ? 0.55 // remote, but restricted to a region the candidate isn't in, or not tied to the place they chose
        : 1
      : locations.length === 0
        ? 0.7
        : locations.some((l) => placeNamed(jl, l) || (l === "remote" && jl.includes("remote")))
          ? 1
          : locations.some((l) => l.includes("india") && jl.includes("india"))
            ? 0.6
            : 0.3;

  // compensation
  let compScore = 0.8; // undisclosed salary is the norm in real postings — near-neutral here, flagged in quality
  if (job.salaryMax != null && minSalary != null) {
    const max = job.currency === "INR" ? job.salaryMax : job.salaryMax * 30;
    compScore = max >= minSalary * 1.15 ? 1 : max >= minSalary ? 0.85 : max >= minSalary * 0.85 ? 0.55 : 0.3;
  }

  // The candidate's own search leans on answering it; the profile's search leans on their skills.
  const weights = typed ? { skills: 0.2, seniority: 0.12, industry: 0.04, career_goal: 0.38, location: 0.14, compensation: 0.12 } : { skills: 0.28, seniority: 0.16, industry: 0.08, career_goal: 0.24, location: 0.12, compensation: 0.12 };
  const raw = skillScore * weights.skills + seniorityScore * weights.seniority + industryScore * weights.industry + goalScore * weights.career_goal + locationScore * weights.location + compScore * weights.compensation;
  // "Not for me" learning (spec: it must actually affect future ranking, not just hide the one job): a
  // small, bounded penalty once the same reason has repeated enough times to be a pattern rather than
  // noise — see domain/career/learning.ts. Never enough on its own to erase an otherwise strong match.
  const learned = ctx.learnedSignals?.length ? learnedRankingEffect(job, dna.seniority, ctx.learnedSignals) : { points: 0 };
  // A remote role the employer restricts to another region can be worth a look, never a "strong" opportunity.
  // A posting that never names the candidate's field in its title, tags, skills or requirements is at
  // most a stretch, and one that doesn't mention it at all is a low fit — shared generic skills can't lift it.
  // A role below the level the candidate is after is never "strong": one level down is worth considering at
  // most, two or more is a stretch — the right field can't make an analyst role a fit for a director.
  const levelCeiling = delta <= -2 ? 64 : delta === -1 ? 79 : 96;
  // A typed or role search: every one of its words must be in the posting for more than a low fit, and in its title,
  // tags, skills or requirements for more than a stretch. One word ("operations") in the title isn't the search
  // ("insurance operations"), and a word only in passing in the description doesn't make it the job (owner, 2026-11-26).
  const answered = !typed ? 96 : !typed.complete ? 54 : typed.onlyInBody.length ? 64 : 96;
  const ceiling = Math.min(openTo === false ? 74 : 96, levelCeiling, answered, !field.length || inTitle.length || inHead.length ? 96 : inBody.length ? 64 : 54);
  const score = Math.round(Math.max(20, Math.min(ceiling, raw * 100 - learned.points)));

  const reasons: AlignmentReason[] = [
    { dimension: "skills", label: "Skill alignment", score: skillScore, summary: overlap.length ? `${overlap.length} of your skills appear in this posting (${overlap.slice(0, 3).join(", ")}).` : "Few of your skills appear in this posting." },
    { dimension: "seniority", label: "Seniority alignment", score: seniorityScore, summary: !target ? "No level picked in Refine." : delta === 0 ? (target.from === "current_role" ? "Same level as your current role." : target.from === "refine" ? "A level you picked in Refine." : "The level you searched for.") : delta === 1 ? "One step up — a growth move." : delta > 1 ? "Two or more levels above what you're after." : `Below ${levelWord}.` },
    { dimension: "industry", label: "Industry alignment", score: industryScore, summary: ctx.forRole ? "Not weighed when searching as a role." : industryScore === 1 ? `${job.industry} is one of your target industries.` : `${job.industry} is outside your listed industries.` },
    { dimension: "career_goal", label: typed ? "Search match" : "Career-goal alignment", score: goalScore, summary: typed ? (typed.inTitle ? `The role title matches your search (${typed.matched.slice(0, 3).join(", ")}).` : typed.complete ? `Your search (${typed.matched.slice(0, 3).join(", ")}) appears in the posting, not in its title.` : `The posting doesn't mention ${typed.missing.slice(0, 3).join(", ")}.`) : !field.length ? "Add a headline or career goal to your Career Profile to sharpen this." : inTitle.length ? `The role title is in your field (${inTitle.slice(0, 3).join(", ")}).` : inHead.length ? `Your field (${inHead.slice(0, 2).join(", ")}) appears in the posting's requirements or tags, not in its title.` : inBody.length ? `Your field (${inBody.slice(0, 2).join(", ")}) is only mentioned in the description.` : `The posting doesn't mention your field (${field.slice(0, 3).join(", ")}).` },
    { dimension: "location", label: "Location alignment", score: locationScore, summary: locationScore === 1 ? `${job.location} (${job.workMode}) fits your preferences.` : anywhereOnly ? `${job.location}: remote anywhere, not in the places you picked.` : openTo === false ? `${job.location}: remote, but the employer restricts hiring to that region.` : locations.length === 0 ? "Pick places in Refine's Location to sharpen this." : `${job.location} is outside your preferred locations.` },
    { dimension: "compensation", label: "Compensation alignment", score: compScore, summary: job.salaryMax == null ? "Salary not disclosed." : minSalary == null ? "No minimum salary picked in Refine." : compScore >= 0.85 ? "Range meets or exceeds your minimum." : "Range is below your minimum." },
  ];

  const highlights: string[] = [];
  if (skillScore >= 0.75) highlights.push("High relevance");
  if (compScore >= 0.85 && job.salaryMax != null) highlights.push("Good salary");
  if (delta === 1) highlights.push("Growth move");
  if (job.workMode === "remote") highlights.push("Remote");
  if (now - new Date(job.postedAt).getTime() < 3 * DAY) highlights.push("New");
  if (learned.note) highlights.push(learned.note);

  return { jobId: job.id, score, fit: fitLabel(score), reasons, highlights: highlights.slice(0, 3), computedAt: new Date(now).toISOString() };
}

export function computeQuality(job: CanonicalJob | Job, sources: Record<string, JobSource>, now = Date.now()): JobQuality {
  const ageDays = Math.floor((now - new Date(job.postedAt).getTime()) / DAY);
  const sourceIds = "sourceIds" in job ? job.sourceIds : [job.sourceId];
  const reliabilities = sourceIds.map((id) => sources[id]?.reliability ?? "medium");
  const bestReliability = reliabilities.includes("high") ? "high" : reliabilities.includes("medium") ? "medium" : "low";
  const signals: JobQualitySignal[] = [
    { key: "freshness", label: "Posting freshness", value: ageDays === 0 ? "Posted today" : `Posted ${ageDays} day${ageDays === 1 ? "" : "s"} ago`, sentiment: ageDays <= 7 ? "positive" : ageDays <= 21 ? "neutral" : "caution" },
    { key: "repost", label: "Repeated posting", value: job.repostCount ? `Reposted ${job.repostCount}×` : "Not reposted", sentiment: job.repostCount ? "caution" : "positive" },
    { key: "duplicates", label: "Duplicate postings", value: sourceIds.length > 1 ? `Seen on ${sourceIds.length} platforms` : "Single listing", sentiment: "neutral" },
    { key: "apply_destination", label: "Application destination", value: job.applyPath === "employer_site" ? "Employer career site" : job.applyPath === "platform" ? "Job platform form" : job.applyPath === "email" ? "Email" : "Unknown", sentiment: job.applyPath === "employer_site" ? "positive" : job.applyPath === "unknown" ? "caution" : "neutral" },
    { key: "employer_site", label: "Employer career-page presence", value: job.onEmployerSite ? "Listed on employer site" : "Not found on employer site", sentiment: job.onEmployerSite ? "positive" : "caution" },
    { key: "salary_transparency", label: "Salary transparency", value: job.salaryMax != null ? "Salary range provided" : "Salary not provided", sentiment: job.salaryMax != null ? "positive" : "neutral" },
    { key: "source_reliability", label: "Source reliability", value: `${bestReliability[0].toUpperCase()}${bestReliability.slice(1)}`, sentiment: bestReliability === "high" ? "positive" : bestReliability === "medium" ? "neutral" : "caution" },
    { key: "apply_path", label: "Application path", value: job.applyPath === "unknown" ? "Unclear" : "Direct", sentiment: job.applyPath === "unknown" ? "caution" : "positive" },
    { key: "last_observed", label: "Last observed", value: OBSERVED_AT.format(new Date(job.observedAt)), sentiment: "neutral" },
  ];
  const positives = signals.filter((s) => s.sentiment === "positive").length;
  const cautions = signals.filter((s) => s.sentiment === "caution").length;
  const confidence: HiringConfidence = cautions >= 3 || ageDays > 30 ? "low" : positives >= 6 && cautions === 0 ? "high" : "moderate";
  const parts: string[] = [];
  parts.push(ageDays <= 7 ? "The role is recent" : ageDays <= 21 ? "The role is a few weeks old" : "The role has been open for a while");
  parts.push(job.onEmployerSite ? "and appears on the employer career site." : "but was not found on the employer career site.");
  if (job.salaryMax == null) parts.push("Salary information is not provided.");
  if (job.repostCount) parts.push(`It has been reposted ${job.repostCount} time${job.repostCount === 1 ? "" : "s"}.`);
  return { jobId: job.id, confidence, summary: parts.join(" "), signals };
}
