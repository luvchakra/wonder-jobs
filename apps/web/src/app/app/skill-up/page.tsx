"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, ChevronDown, GraduationCap, Plus, Sparkles, X } from "lucide-react";
import { confidence, type Confidence, type ConfidenceLevel } from "@/domain/skills/confidence";
import { useCareerStore, type SavedSkill } from "@/store/career";
import { useJobsStore } from "@/store/jobs";
import { skillGaps, type GapJob } from "@/domain/skills/gap";
import { certificationsAsked, type CertJob } from "@/domain/skills/certifications";
import { searchTerm } from "@/domain/skills/learn";
import { GENERIC_SKILLS, mentions } from "@/services/jobs/matching";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { EmptyState } from "@/components/common/States";
import { toast } from "@/components/feedback/Toast";
import { Resources, type LearnItem } from "@/components/skillup/Resources";
import { SavedSkills, SaveButton } from "@/components/skillup/SavedSkills";
import { CourseLink, Courses, useCourses } from "@/components/skillup/Courses";
import { courseFor } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";

interface Learn {
  available: boolean;
  skills: Record<string, LearnItem[]>;
  certs: Record<string, LearnItem | null>;
}

const NONE: string[] = [];
const NO_SAVED: SavedSkill[] = [];
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/**
 * Skill Up (owner, 2026-10-20), under You: where the candidate gets better at what their jobs ask for. The
 * skills and certifications come from the postings that fit them, compared with their own Career Profile —
 * counted, not assumed — and each says which postings asked. Where to learn is Microsoft Learn's public catalog
 * (its certifications and learning paths) and each platform's own search for the exact term.
 */
export default function SkillUpPage() {
  const skills = useCareerStore((s) => s.dna.skills);
  const goals = useCareerStore((s) => s.dna.growthAreas);
  const held = useCareerStore((s) => s.dna.history?.certifications);
  const jobs = useJobsStore((s) => s.jobs);
  const matches = useJobsStore((s) => s.matches);
  const closed = useJobsStore((s) => s.closed);
  const rejected = useJobsStore((s) => s.rejected);

  // The jobs that fit the candidate: what they'd actually apply to, which is what they'd want to be ready for.
  const fitting = useMemo(() => {
    const out: (GapJob & CertJob)[] = [];
    for (const m of Object.values(matches)) {
      const j = jobs[m.jobId];
      if (!j || (m.fit !== "strong" && m.fit !== "worth_considering") || closed[j.id] || rejected[j.id]) continue;
      out.push({ id: j.id, title: j.title, company: j.company, skills: j.skills ?? [], strong: m.fit === "strong", text: [j.title, (j.requirements ?? []).join("\n"), (j.niceToHave ?? []).join("\n"), j.description ?? ""].join("\n") });
    }
    return out;
  }, [matches, jobs, closed, rejected]);

  const haveNames = useMemo(() => skills.map((s) => s.name), [skills]);
  const hidden = useCareerStore((s) => s.skillUpHidden ?? NONE);
  const saved = useCareerStore((s) => s.skillUpSaved ?? NO_SAVED);
  const isSaved = (name: string) => saved.some((x) => x.name.toLowerCase() === name.toLowerCase());
  // Skills a posting names in its text count as well as its tags, by the same whole-word rule matching uses.
  const report = useMemo(() => skillGaps(haveNames, fitting, { mentions, generic: GENERIC_SKILLS, goals, hidden }), [haveNames, fitting, goals, hidden]);
  const courses = useCourses();
  const gapNames = useMemo(() => report.gaps.map((g) => g.skill), [report]);
  const certNames = useMemo(() => (held ?? []).map((c) => c.name), [held]);
  const certs = useMemo(() => certificationsAsked(fitting, certNames, 6, hidden), [fitting, certNames, hidden]);
  // Shown most-confident first, so the order on screen is the order of the scores.
  const rankedGaps = useMemo(() => report.gaps.map((g) => ({ g, c: confidence({ jobs: g.jobs, strong: g.strong, plain: g.tagged, generic: g.generic, goal: g.goal }, report.considered) })).sort((a, b) => b.c.score - a.c.score), [report]);

  // Microsoft Learn, asked once for everything on screen — specific skills only: "Risk" or "Agile" match too much to mean anything.
  const [learn, setLearn] = useState<Learn | null>(null);
  // Saved skills are asked too, so My Saved Skills can show where to learn them.
  const skillKey = [...new Set([...report.gaps.filter((g) => !g.generic).map((g) => g.skill), ...saved.filter((x) => x.kind === "skill").map((x) => x.name)])].join("|");
  const certKey = [...new Set([...certs.map((c) => c.name), ...saved.filter((x) => x.kind === "certification").map((x) => x.name)])].join("|");
  useEffect(() => {
    if (!skillKey && !certKey) return;
    let off = false;
    fetch(`/api/skill-up/learn?skills=${encodeURIComponent(skillKey)}&certs=${encodeURIComponent(certKey)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Learn>) : null))
      .then((d) => !off && setLearn(d))
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [skillKey, certKey]);

  // The candidate's own claim, on their click: added at the level the Career Profile editor starts with.
  const addSkill = (skill: string) => {
    const before = useCareerStore.getState().dna.skills;
    if (before.some((s) => s.name.toLowerCase() === skill.toLowerCase())) return;
    useCareerStore.getState().updateDNA({ skills: [...before, { name: skill, level: 3 }] });
    toast.success(`${skill} added to your Career Profile`, "Your matches are re-scored with it.", { label: "Undo", onClick: () => useCareerStore.getState().updateDNA({ skills: before }) });
  };
  // Not something they want to learn: never suggested again, until they restore it at the bottom of the page.
  const remove = (name: string) => {
    useCareerStore.getState().hideSkillUp(name);
    toast.info(`Removed ${name}`, "Skill Up won't suggest it again.", { label: "Undo", onClick: () => useCareerStore.getState().restoreSkillUp(name) });
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Skill Up" description="What the jobs that fit you ask for, and where to learn it." />
      {saved.length > 0 && (
        <div className="mb-6">
          <SavedSkills items={saved} learn={learn} />
        </div>
      )}
      <Courses courses={courses} gaps={gapNames} />
      {!skills.length ? (
        <EmptyState icon={<GraduationCap className="size-5" aria-hidden />} title="Add your skills first" body="Skill Up compares what your jobs ask for with the skills in your Career Profile." action={{ label: "Open Career Profile", href: "/app/career-dna" }} />
      ) : !fitting.length ? (
        <EmptyState icon={<GraduationCap className="size-5" aria-hidden />} title="No matching jobs to compare yet" body="Skill Up learns from the jobs that fit you. Search, then come back." action={{ label: "Find jobs", href: "/app/jobs" }} />
      ) : (
        <div className="flex flex-col gap-6">
          {/* The three numbers the page is about, each counted from the list below it. */}
          <dl className="grid grid-cols-3 gap-2">
            <Stat label="Jobs compared" value={fitting.length} />
            <Stat label="Skills to build" value={report.gaps.length} />
            <Stat label="Certifications" value={certs.length} />
          </dl>
          {learn && !learn.available && <p className="-mt-3 text-[12px] text-ink-3">Microsoft Learn couldn&apos;t be reached just now, so only the platform searches are shown.</p>}

          {report.strengths.length > 0 && (
            <section aria-labelledby="bring" className="rounded-[16px] border border-line bg-surface p-4">
              <h2 id="bring" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
                <Sparkles className="size-4 text-brand-600" aria-hidden /> What you already bring — lead with these
              </h2>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {report.strengths.map((s) => (
                  <li key={s.skill} className="rounded-full bg-success-100/60 px-2.5 py-1 text-[12px] font-medium text-success-600">
                    {s.skill} <span className="font-normal opacity-80">· {s.jobs}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="build">
            <h2 id="build" className="mb-2 text-[15px] font-semibold text-ink">
              Skills to build
            </h2>
            {report.gaps.length === 0 ? (
              <p className="rounded-[16px] border border-line bg-surface p-4 text-[14px] text-ink-3">The jobs that fit you ask for nothing your Career Profile doesn&apos;t already show.</p>
            ) : (
              <ul className="overflow-hidden rounded-[16px] border border-line bg-surface">
                {rankedGaps.map(({ g, c }) => {
                  const course = courseFor(courses ?? [], g.skill);
                  return (
                  <Row key={g.skill} title={g.skill} count={g.jobs} of={report.considered} note={[g.strong ? `${g.strong} strong` : "", g.goal ? "your growth area" : "", isSaved(g.skill) ? "saved" : ""].filter(Boolean).join(" · ")} confidence={c}>
                    <AskedBy jobs={g.examples} more={g.jobs - g.examples.length} />
                    {course && (
                      <div className="mt-3">
                        <CourseLink course={course} />
                      </div>
                    )}
                    <Resources term={g.skill} items={learn?.skills[g.skill] ?? []} />
                    <div className="mt-3 flex flex-wrap gap-x-4">
                      <SaveButton name={g.skill} kind="skill" saved={isSaved(g.skill)} />
                      <button type="button" onClick={() => addSkill(g.skill)} className="inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-ink">
                        <Plus className="size-4" aria-hidden /> I already have this
                      </button>
                      <RemoveButton name={g.skill} onRemove={remove} />
                    </div>
                  </Row>
                  );
                })}
              </ul>
            )}
          </section>

          {certs.length > 0 && (
            <section aria-labelledby="certs">
              <h2 id="certs" className="mb-2 text-[15px] font-semibold text-ink">
                Certifications employers ask for
              </h2>
              <ul className="overflow-hidden rounded-[16px] border border-line bg-surface">
                {certs.map((c) => {
                  const official = learn?.certs[c.name];
                  return (
                    <Row key={c.name} title={c.name} count={c.jobs} of={report.considered} note={[c.strong ? `${c.strong} strong` : "", isSaved(c.name) ? "saved" : ""].filter(Boolean).join(" · ")} icon={<Award className="size-3.5 text-brand-600" aria-hidden />} confidence={confidence({ jobs: c.jobs, strong: c.strong, plain: c.jobs }, report.considered)}>
                      <AskedBy jobs={c.examples} more={c.jobs - c.examples.length} />
                      <Resources term={searchTerm(c.name)} items={official ? [official] : []} />
                      <div className="mt-3 flex flex-wrap gap-x-4">
                        <SaveButton name={c.name} kind="certification" saved={isSaved(c.name)} />
                        <RemoveButton name={c.name} onRemove={remove} />
                      </div>
                    </Row>
                  );
                })}
              </ul>
            </section>
          )}

          {hidden.length > 0 && (
            <p className="text-[12px] text-ink-3">
              {plural(hidden.length, "suggestion")} removed.{" "}
              <button type="button" onClick={() => useCareerStore.getState().restoreSkillUp()} className="font-medium text-brand-600 hover:underline">
                Show them again
              </button>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function RemoveButton({ name, onRemove }: { name: string; onRemove: (name: string) => void }) {
  return (
    <button type="button" onClick={() => onRemove(name)} className="inline-flex min-h-10 items-center gap-1 text-[13px] font-medium text-ink-3 hover:text-danger-600">
      <X className="size-4" aria-hidden /> Not for me
    </button>
  );
}

const RING: Record<ConfidenceLevel, string> = { high: "text-success-600", medium: "text-brand-600", low: "text-warning-600" };
const LEVEL_WORD: Record<ConfidenceLevel, string> = { high: "High", medium: "Medium", low: "Low" };

/** The confidence score as a ring that fills with it, the number inside. */
function ConfidenceRing({ c }: { c: Confidence }) {
  const r = 15;
  const length = 2 * Math.PI * r;
  return (
    <span className={cn("relative inline-flex size-10 shrink-0 items-center justify-center", RING[c.level])} role="img" aria-label={`${LEVEL_WORD[c.level]} confidence, ${c.score} out of 100`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="3.5" />
        <circle cx="18" cy="18" r={r} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(c.score / 100) * length} ${length}`} />
      </svg>
      <span className="text-[12px] font-semibold tabular-nums">{c.score}</span>
    </span>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[14px] border border-line bg-surface px-3 py-2.5">
      <dd className="text-[20px] font-semibold leading-tight text-ink">{value.toLocaleString("en-IN")}</dd>
      <dt className="text-[11px] text-ink-3">{label}</dt>
    </div>
  );
}

/** One skill or certification: its confidence ring, name, how many jobs ask, and the detail — with why the score is what it is — when opened. */
function Row({ title, count, of, note, icon, confidence: c, children }: { title: string; count: number; of: number; note?: string; icon?: React.ReactNode; confidence: Confidence; children: React.ReactNode }) {
  return (
    <li className="border-b border-line last:border-b-0">
      <details className="group">
        <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
          <ConfidenceRing c={c} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              {icon}
              <span className="truncate text-[15px] font-semibold text-ink">{title}</span>
            </span>
            <span className="mt-0.5 block truncate text-[12px] text-ink-3">
              <span className={cn("font-medium", RING[c.level])}>{LEVEL_WORD[c.level]}</span> · {count} of {of} jobs{note ? ` · ${note}` : ""}
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-ink-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-4 pb-4">
          <p className="mb-3 rounded-[10px] bg-surface-2 px-3 py-2 text-[12px] text-ink-3">
            <span className="font-medium text-ink-2">Confidence {c.score}/100:</span> {c.parts.join(", ")}.
          </p>
          {children}
        </div>
      </details>
    </li>
  );
}

function AskedBy({ jobs, more }: { jobs: GapJob[]; more: number }) {
  return (
    <div>
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-ink-4">Asked by</h3>
      <ul className="mt-1 flex flex-col">
        {jobs.map((j) => (
          <li key={j.id}>
            <Link href={`/app/jobs/${j.id}`} className="flex min-h-9 min-w-0 items-baseline gap-1.5 text-[13px] hover:underline">
              <span className="truncate font-medium text-brand-600">{j.title}</span>
              <span className="shrink-0 text-ink-3">{j.company}</span>
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-[12px] text-ink-4">and {plural(more, "other job")}</p>}
    </div>
  );
}
