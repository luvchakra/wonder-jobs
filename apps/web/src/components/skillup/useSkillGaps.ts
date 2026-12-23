"use client";
import { useMemo } from "react";
import { useCareerStore } from "@/store/career";
import { useJobsStore } from "@/store/jobs";
import { skillGaps, type GapJob } from "@/domain/skills/gap";
import type { CertJob } from "@/domain/skills/certifications";
import { GENERIC_SKILLS, mentions } from "@/services/jobs/matching";

const NONE: string[] = [];

/**
 * The jobs that fit the member (what they'd actually apply to, so what they'd want to be ready for) and what those jobs
 * ask for that their Career Profile doesn't show. Skills a posting names in its text count as well as its tags, by the
 * same whole-word rule matching uses.
 */
export function useSkillGaps() {
  const skills = useCareerStore((s) => s.dna.skills);
  const goals = useCareerStore((s) => s.dna.growthAreas);
  const hidden = useCareerStore((s) => s.skillUpHidden ?? NONE);
  const jobs = useJobsStore((s) => s.jobs);
  const matches = useJobsStore((s) => s.matches);
  const closed = useJobsStore((s) => s.closed);
  const rejected = useJobsStore((s) => s.rejected);
  const fitting = useMemo(() => {
    const out: (GapJob & CertJob)[] = [];
    for (const m of Object.values(matches)) {
      const j = jobs[m.jobId];
      if (!j || (m.fit !== "strong" && m.fit !== "worth_considering") || closed[j.id] || rejected[j.id]) continue;
      out.push({ id: j.id, title: j.title, company: j.company, skills: j.skills ?? [], strong: m.fit === "strong", text: [j.title, (j.requirements ?? []).join("\n"), (j.niceToHave ?? []).join("\n"), j.description ?? ""].join("\n") });
    }
    return out;
  }, [matches, jobs, closed, rejected]);
  const report = useMemo(() => skillGaps(skills.map((s) => s.name), fitting, { mentions, generic: GENERIC_SKILLS, goals, hidden }), [skills, fitting, goals, hidden]);
  return { fitting, report };
}
