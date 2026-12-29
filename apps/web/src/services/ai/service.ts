/**
 * AI provider abstraction (spec §22). Application code talks to `AIService`;
 * providers implement a single `complete` primitive plus optional native
 * task overrides. WonderWorks AI runs locally (deterministic templates) so the
 * product works without any external key; BYOK providers call vendor APIs
 * from the server only.
 */
import type { AIProviderId, AITask, AIUsageRecord } from "@/domain/ai/types";
import { ProviderError } from "@/domain/ai/types";
import type { CareerDNA } from "@/domain/career/types";
import { historyOf, sortExperience } from "@/domain/career/history";
import type { CanonicalJob, Job } from "@/domain/jobs/types";
import type { PromptId } from "@/domain/ai/prompts";
import { parseTranslation, textsToTranslate, translationPrompt, type JobTexts } from "@/domain/translate/translate";
import { aiHistoryPrompt, rulesAsAIJson, type HistoryDraft } from "@/domain/career/historyImport";
import { newId } from "@/lib/ids";
import { branded } from "@/lib/brand/current";

export interface CompletionRequest {
  task: AITask;
  /** Which server-held instructions the model runs under (`server/ai/systemPrompts.ts`); the browser never holds them. */
  promptId: PromptId;
  /** Context for the model: candidate + role facts. */
  prompt: string;
  /** Deterministic starting draft. Template providers return it verbatim; models refine it. */
  draft?: string;
  maxTokens?: number;
  runId?: string;
  /** Extraction, not drafting: the model gets the prompt alone (the draft is only the no-model fallback). */
  extract?: boolean;
}

/** Prompt a real model receives: the facts, then the draft to improve. */
export function composePrompt(req: CompletionRequest) {
  return req.draft && !req.extract ? `${req.prompt}\n\n---\nStarting draft (rewrite and improve it; keep every fact truthful to the context above; where a fact is missing use a [bracketed placeholder]; output only the finished text, no preamble):\n\n${req.draft}` : req.prompt;
}

export interface CompletionResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface AIProvider {
  readonly id: AIProviderId;
  readonly model: string;
  complete(req: CompletionRequest): Promise<CompletionResult>;
}

export interface GenerateArtifactInput {
  job: CanonicalJob | Job;
  dna: CareerDNA;
  runId?: string;
}

export interface AIService {
  readonly provider: AIProvider;
  generateResume(input: GenerateArtifactInput): Promise<string>;
  generateCoverLetter(input: GenerateArtifactInput): Promise<string>;
  generateScreeningAnswers(input: GenerateArtifactInput): Promise<string>;
  careerInsight(input: { dna: CareerDNA; strongMatches: number; topTitles: string[] }): Promise<string>;
  generateFollowUpEmail(input: GenerateArtifactInput & { appliedAt?: string; kind: "follow_up" | "thank_you" }): Promise<string>;
  /** A draft answer to one question on an employer's form (JobsApply §23–§26). The candidate reviews it; it's never filled unreviewed. */
  answerApplicationQuestion(input: GenerateArtifactInput & { question: string; metric?: string }): Promise<string>;
  /**
   * The model's reading of the candidate's résumé as JSON — a proposal only. The reply is untrusted:
   * `groundAIHistory` (application code) decides what of it may be shown. `byModel` is false when no
   * model is connected and the rules' own reading came back instead.
   */
  readCareerHistory(input: { resumeText: string; rules: HistoryDraft }): Promise<{ reply: string; byModel: boolean; model: string }>;
  /**
   * Interview practice (a test, flashcards, the mock interviewer's next question, its review): the model's raw
   * reply, parsed and checked by `domain/applications/practice.ts` before anything is shown. `byModel` is false
   * when no model is connected — there is no template for these, so nothing came back.
   */
  practice(input: GenerateArtifactInput & { kind: "interview_quiz" | "interview_flashcards" | "mock_interview" | "mock_review"; transcript?: string }): Promise<{ text: string; byModel: boolean }>;
  /**
   * A job's own words — title, description, requirements, nice-to-haves — in another language (`translate_job`): the
   * model's translation, checked by `parseTranslation`, shown as AI-translated. `texts` is null when nothing usable came
   * back; `byModel` is false when no model is connected — there is no template for a translation. `clipped`: a long
   * description was translated in its first part only.
   */
  translate(input: { job: JobTexts; language: string; runId?: string }): Promise<{ texts: JobTexts | null; byModel: boolean; clipped: boolean }>;
  /**
   * The AI relevance check (`match_jobs`): the model's raw reply for a search's leading postings, checked by
   * `domain/jobs/aiMatch.ts::parseAiMatch` before anything changes. Empty when no model is connected.
   */
  matchJobs(input: { prompt: string; runId?: string }): Promise<{ text: string; byModel: boolean }>;
  usage(): AIUsageRecord[];
}

const approxTokens = (s: string) => Math.max(1, Math.round(s.length / 4));

/**
 * WonderWorks AI. When the deployment has a platform model (see
 * server/providers/platform.ts) requests go through `/api/ai/complete` with
 * provider "wonderjobs"; otherwise, and when signed out, the deterministic
 * template draft is returned so the product always works. Which one happened
 * is visible in the usage record's model ("wonder-1" = template).
 */
export class WonderWorksAIProvider implements AIProvider {
  readonly id: AIProviderId = "wonderjobs";
  readonly model = "wonder-1";
  /** Null = unknown; the first request finds out. */
  private static remote: boolean | null = null;
  constructor(private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)), private readonly platformEnabled: () => boolean | null = () => WonderWorksAIProvider.remote) {}

  static setRemote(v: boolean | null) {
    WonderWorksAIProvider.remote = v;
  }

  async complete(req: CompletionRequest): Promise<CompletionResult> {
    const enabled = this.platformEnabled();
    if (enabled !== false && typeof fetch !== "undefined") {
      try {
        const res = await fetch("/api/ai/complete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: "wonderjobs", task: req.task, promptId: req.promptId, prompt: composePrompt(req), maxTokens: req.maxTokens }) });
        const data = (await res.json().catch(() => ({}))) as Partial<CompletionResult> & { error?: string; kind?: ProviderError["kind"]; paused?: boolean };
        if (res.ok && typeof data.text === "string") {
          WonderWorksAIProvider.remote = true;
          return { text: data.text, model: data.model ?? "wonderjobs", inputTokens: data.inputTokens ?? 0, outputTokens: data.outputTokens ?? 0 };
        }
        if (data.paused) {
          // Off or at its monthly limit for now: a template this time, and asked again next time.
        } else if (res.status === 409 || res.status === 401) WonderWorksAIProvider.remote = false; // not configured / not signed in → templates
        else throw new ProviderError("wonderjobs", data.kind ?? "unknown", data.error ?? `WonderWorks AI request failed (${res.status})`);
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        // Network problem reaching our own server: fall back to the template for this request.
      }
    }
    await this.sleep(120 + Math.min(600, (req.draft ?? req.prompt).length / 6));
    const text = req.draft ?? req.prompt;
    return { text, model: this.model, inputTokens: approxTokens(req.prompt), outputTokens: approxTokens(text) };
  }
}

/** Facts a model gets before drafting. Never includes secrets; the candidate reviews everything before it leaves the product. */
function contextFor(dna: CareerDNA, job?: CanonicalJob | Job) {
  const lines = [
    `CANDIDATE`,
    `Name: ${dna.name || "[name]"}`,
    `Headline: ${dna.headline || "[headline]"}`,
    `Level: ${dna.seniority} · ${dna.yearsExperience || "[years]"} years`,
    `Career goal: ${dna.careerGoal || "[goal]"}`,
    `Skills: ${dna.skills.map((s) => `${s.name} (${s.level}/5)`).join(", ") || "[skills]"}`,
    `Industries: ${dna.industries.join(", ") || "[industries]"}`,
    `Strengths: ${dna.strengths.join("; ") || "[strengths]"}`,
    `Preferred locations: ${dna.preferredLocations.join(", ") || "[locations]"}`,
  ];
  if (job) {
    lines.push(``, `ROLE`, `Title: ${job.title}`, `Company: ${job.company}`, `Location: ${job.location} (${job.workMode})`, `Industry: ${job.industry}`, `Skills listed: ${job.skills.join(", ") || "not stated"}`, `Requirements: ${job.requirements.join(" | ") || "not stated"}`, `Posting excerpt: ${job.description.slice(0, 2500)}`);
  }
  return lines.join("\n");
}

/** The candidate's own recorded roles and achievements — the only facts an application answer may cite. */
function historyFacts(dna: CareerDNA) {
  const h = historyOf(dna);
  const roles = sortExperience(h.experience).slice(0, 3);
  if (!roles.length && !h.summary) return "";
  const lines = [``, `CAREER HISTORY (the candidate's own facts)`];
  if (h.summary) lines.push(`Summary: ${h.summary}`);
  for (const r of roles) {
    lines.push(`- ${r.title} at ${r.employer} (${r.startDate}–${r.current ? "present" : r.endDate ?? ""})`);
    for (const b of r.bullets.slice(0, 4)) lines.push(`  • ${b.text}`);
  }
  return lines.join("\n");
}

export class TemplateAIService implements AIService {
  private records: AIUsageRecord[] = [];
  constructor(public readonly provider: AIProvider, private readonly onUsage?: (r: AIUsageRecord) => void, private readonly costPerMTok: { input: number; output: number } | null = null) {}

  private async run(task: AITask, promptId: PromptId, context: string, draft: string, runId?: string, extra: Partial<CompletionRequest> = {}) {
    return (await this.runFull(task, promptId, context, draft, runId, extra)).text;
  }

  private async runFull(task: AITask, promptId: PromptId, context: string, draft: string, runId?: string, extra: Partial<CompletionRequest> = {}) {
    const res = await this.provider.complete({ task, promptId, prompt: context, draft, runId, ...extra });
    const cost = this.costPerMTok ? (res.inputTokens * this.costPerMTok.input + res.outputTokens * this.costPerMTok.output) / 1_000_000 : null;
    const rec: AIUsageRecord = { id: newId("use"), at: new Date().toISOString(), provider: this.provider.id, model: res.model, task, inputTokens: res.inputTokens, outputTokens: res.outputTokens, costUsd: cost, runId };
    this.records.push(rec);
    this.onUsage?.(rec);
    return res;
  }

  async readCareerHistory({ resumeText, rules }: { resumeText: string; rules: HistoryDraft }) {
    const fallback = rulesAsAIJson(rules);
    const res = await this.runFull("candidate_understanding", "career_history", aiHistoryPrompt(resumeText), fallback, undefined, { extract: true, maxTokens: 4096 });
    // The template provider hands the fallback back unchanged: no model read anything.
    return { reply: res.text, byModel: !(res.model === "wonder-1" && res.text === fallback), model: res.model };
  }

  usage() {
    return this.records;
  }

  async practice({ job, dna, kind, transcript, runId }: GenerateArtifactInput & { kind: "interview_quiz" | "interview_flashcards" | "mock_interview" | "mock_review"; transcript?: string }) {
    const context = [contextFor(dna, job), historyFacts(dna), transcript !== undefined ? `\nINTERVIEW TRANSCRIPT SO FAR\n${transcript || "(none yet — ask the opening question)"}` : ""].filter(Boolean).join("\n");
    const res = await this.runFull("interview_practice", kind, context, "", runId, { extract: true, maxTokens: kind === "mock_interview" ? 300 : 4096 });
    return { text: res.text, byModel: !(res.model === "wonder-1" && res.text === "") };
  }

  async matchJobs({ prompt, runId }: { prompt: string; runId?: string }) {
    const res = await this.runFull("ranking", "match_jobs", prompt, "", runId, { extract: true, maxTokens: 3000 });
    return { text: res.text, byModel: !(res.model === "wonder-1" && res.text === "") };
  }

  async translate({ job, language, runId }: { job: JobTexts; language: string; runId?: string }) {
    // The posting travels as tagged data (the server prompt says so); tag lookalikes inside it are dropped, a long description clipped.
    const { texts, clipped } = textsToTranslate(job);
    const res = await this.runFull("job_translation", "translate_job", translationPrompt(language, texts), "", runId, { extract: true, maxTokens: 6000 });
    // The reply is a proposal: application code decides what of it is shown.
    return { texts: parseTranslation(res.text, texts), byModel: !(res.model === "wonder-1" && res.text === ""), clipped };
  }

  async generateResume({ job, dna, runId }: GenerateArtifactInput) {
    // Grounded strictly in Career DNA: the domain model carries no employment history (no companies,
    // titles, dates or metrics), so any "experience" bullet here would be invented outright. The
    // fabricated version of this template used to write "Led roadmap and discovery for a consumer
    // product used by millions" for every candidate, regardless of what they'd actually entered.
    const matched = job.skills.filter((s) => dna.skills.some((d) => d.name.toLowerCase() === s.toLowerCase()));
    const industryPhrase = dna.industries.length ? dna.industries.slice(0, 2).join(" and ").toLowerCase() : "[your industries]";
    const strengthLines = dna.strengths.length ? dna.strengths.map((s) => `- ${s}`) : ["- [Add a strength to your Career Profile]"];
    const skillLine = [...matched, ...dna.skills.filter((s) => s.level >= 4).map((s) => s.name)].filter((v, i, a) => a.indexOf(v) === i).slice(0, 8).join(" · ") || "[Add skills to your Career Profile]";
    const text = [
      `# ${dna.name || "[Your name]"}`,
      `${dna.headline || "[Your headline]"}`,
      ``,
      `## Summary`,
      `${dna.yearsExperience ? `${dna.yearsExperience}+ years` : "[years of experience]"} building ${industryPhrase} products. Targeting the ${job.title} role at ${job.company}${matched.length ? `: hands-on with ${matched.slice(0, 4).join(", ")}` : ""}.`,
      ``,
      `## Core strengths`,
      ...strengthLines,
      ``,
      `## Relevant skills`,
      skillLine,
      ``,
      `## Experience`,
      branded("[Add your recent roles here — company, title, dates and 2–3 measurable outcomes. Wonder doesn't have your employment history yet; import a resume that includes dates, or fill this in directly.]"),
    ].join("\n");
    return this.run("resume_generation", "resume", contextFor(dna, job), text, runId);
  }

  async generateCoverLetter({ job, dna, runId }: GenerateArtifactInput) {
    // `dna.industries[0].toLowerCase()` used to throw for a minimal profile with no industries set
    // (Career DNA doesn't require one); and a candidate with exactly one industry had a second,
    // never-claimed one ("consumer") invented to fill out the sentence. Both are fixed below.
    const primaryIndustry = dna.industries[0] ? dna.industries[0].toLowerCase() : "[your industry]";
    const secondIndustry = dna.industries[1]?.toLowerCase();
    const strength0 = dna.strengths[0] ?? "[a strength from your Career Profile]";
    const strength1 = dna.strengths[1];
    const text = [
      `Dear ${job.company} Hiring Team,`,
      ``,
      `I'm excited to apply for the ${job.title} role. Over ${dna.yearsExperience || "[years of experience]"} years in ${primaryIndustry}${secondIndustry ? ` and ${secondIndustry}` : ""} products, I've learned that great outcomes come from clear priorities and honest measurement — both of which I'd bring to ${job.company}.`,
      ``,
      `What draws me to this role: ${job.requirements[1] ? job.requirements[1].toLowerCase() : "the scope"} is exactly the kind of work I do best. ${strength0}.${strength1 ? ` ${strength1}.` : ""}`,
      ``,
      `I'd welcome the chance to talk about how I can help the team move faster with more clarity.`,
      ``,
      `Warm regards,`,
      `${dna.name || "[Your name]"}`,
    ].join("\n");
    return this.run("cover_letter_generation", "cover_letter", contextFor(dna, job), text, runId);
  }

  async generateScreeningAnswers({ job, dna, runId }: GenerateArtifactInput) {
    // Every answer below used to assert something Career DNA doesn't actually contain: an industry-fit
    // claim regardless of whether the industries actually overlap, an invented "shipped end to end"
    // story, and a specific notice period ("30–60 days") nobody entered. Availability, specific project
    // outcomes and employment specifics aren't in the domain model, so they're marked for the candidate
    // to fill in rather than guessed.
    const industryMatch = dna.industries.some((i) => i.toLowerCase() === job.industry.toLowerCase());
    const shippedAnswer = dna.strengths[0] ? `${dna.strengths[0]}. [Add the specific role and outcome before submitting.]` : "[Describe a project you shipped end to end, including your role and the outcome — Wonder doesn't have this in your Career Profile yet.]";
    const text = [
      `Q: Why ${job.company}?`,
      `A: ${job.company} operates in ${job.industry.toLowerCase()}${industryMatch ? ", which is one of my target industries" : ""}. The ${job.title} scope matches my goal${dna.careerGoal ? `: ${dna.careerGoal.toLowerCase()}` : " of growing in this direction"}.`,
      ``,
      `Q: Describe a product you shipped end to end.`,
      `A: ${shippedAnswer}`,
      ``,
      `Q: Notice period / availability`,
      `A: [Add your notice period or availability date.] (Edit this before submitting.)`,
      ``,
      `Q: Expected compensation`,
      `A: ${dna.minSalary ? `Open to discuss; my expectation starts at ₹${Math.round(dna.minSalary / 100_000)}L.` : "[Add your compensation expectation, or leave open to discuss.]"} (Edit this before submitting.)`,
    ].join("\n");
    return this.run("screening_answers", "screening", contextFor(dna, job), text, runId);
  }

  async generateFollowUpEmail({ job, dna, appliedAt, kind, runId }: GenerateArtifactInput & { appliedAt?: string; kind: "follow_up" | "thank_you" }) {
    const when = appliedAt ? new Date(appliedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : "recently";
    const text =
      kind === "thank_you"
        ? [`Subject: Thank you — ${job.title} interview`, ``, `Hi there,`, ``, `Thank you for taking the time to speak with me about the ${job.title} role at ${job.company}. I enjoyed our conversation and came away even more excited about the team's direction.`, ``, `If it's useful, I'm happy to share more detail on ${dna.strengths[0] ? dna.strengths[0].toLowerCase() : "[a relevant strength]"}.`, ``, `Best regards,`, dna.name].join("\n")
        : [`Subject: Following up — ${job.title} application`, ``, `Hi there,`, ``, `I applied for the ${job.title} role at ${job.company} on ${when} and wanted to check in. I'm very interested in the position — ${job.requirements[1] ? job.requirements[1].toLowerCase() : "the scope"} is exactly where I do my best work.`, ``, `I'd welcome the chance to talk. Thank you for your time.`, ``, `Best regards,`, dna.name].join("\n");
    return this.run("cover_letter_generation", "follow_up", contextFor(dna, job), text, runId);
  }

  async answerApplicationQuestion({ job, dna, question, metric, runId }: GenerateArtifactInput & { question: string; metric?: string }) {
    // Grounded only in the candidate's own facts. The template names a real role and a real bullet when the
    // profile has them, and a [bracketed placeholder] where it doesn't — never an invented number (§26).
    const latest = sortExperience(historyOf(dna).experience)[0];
    const bullet = latest?.bullets[0]?.text;
    const q = question.toLowerCase();
    const motivation = /why|interest|excit|attract|motivat|join/.test(q);
    const text = motivation
      ? [
          `The ${job.title} role at ${job.company} lines up with where I want to take my career${dna.careerGoal ? ` — ${dna.careerGoal.replace(/\.$/, "").toLowerCase()}` : ""}.`,
          latest ? `In my current role as ${latest.title} at ${latest.employer}${bullet ? `, I ${bullet.charAt(0).toLowerCase()}${bullet.slice(1).replace(/\.$/, "")}` : ""}${metric ? ` (${metric})` : ""}, and I'd bring that experience to ${job.company}.` : `[Add a sentence about relevant experience — Wonder doesn't have your work history yet.]`,
          dna.strengths[0] ? `${dna.strengths[0]}.` : "",
        ]
          .filter(Boolean)
          .join(" ")
      : latest
        ? `At ${latest.employer}, as ${latest.title}, ${bullet ? `I ${bullet.charAt(0).toLowerCase()}${bullet.slice(1).replace(/\.$/, "")}` : "[describe the situation and what you did]"}.${metric ? ` The result: ${metric}.` : " [Add the measurable result.]"}`
        : branded("[Describe the situation, what you did and the result — Wonder doesn't have your work history yet.]");
    return this.run(
      "screening_answers",
      "form_answer",
      `${contextFor(dna, job)}${historyFacts(dna)}${metric ? `\n\nMETRIC THE CANDIDATE PROVIDED: ${metric}` : ""}\n\nQUESTION (from the employer's form):\n"""${question.slice(0, 800)}"""`,
      text,
      runId,
    );
  }

  async careerInsight({ dna, strongMatches, topTitles }: { dna: CareerDNA; strongMatches: number; topTitles: string[] }) {
    const text = strongMatches
      ? `${strongMatches} strong matches this run, mostly ${topTitles.slice(0, 2).join(" and ")} roles. Your ${dna.skills
          .filter((s) => s.level >= 5)
          .map((s) => s.name)
          .slice(0, 2)
          .join(" and ")} skills are doing the heavy lifting.`
      : "No strong matches this run. Consider widening locations or adding adjacent titles to your goal.";
    return this.run("career_insights", "insight", `${contextFor(dna)}\n\nRUN RESULT\nStrong matches: ${strongMatches}\nTop titles: ${topTitles.join(", ") || "none"}`, text);
  }
}

export function providerErrorMessage(e: unknown): { message: string; kind: ProviderError["kind"] } {
  if (e instanceof ProviderError) return { message: e.message, kind: e.kind };
  return { message: e instanceof Error ? e.message : "Unknown provider error", kind: "unknown" };
}

/**
 * Wraps a BYOK provider so that, only when the user opted in, a failed request
 * is retried on WonderWorks AI (platform-billed). Never silent: the caller sees
 * `fellBack` on the result via usage records carrying provider "wonderjobs".
 */
export class FallbackProvider implements AIProvider {
  readonly id: AIProviderId;
  readonly model: string;
  constructor(private readonly primary: AIProvider, private readonly fallback: AIProvider, private readonly allow: () => boolean, private readonly onFallback?: (reason: string) => void) {
    this.id = primary.id;
    this.model = primary.model;
  }
  async complete(req: CompletionRequest): Promise<CompletionResult> {
    try {
      return await this.primary.complete(req);
    } catch (e) {
      if (!this.allow() || !(e instanceof ProviderError)) throw e;
      this.onFallback?.(e.message);
      return this.fallback.complete(req);
    }
  }
}
