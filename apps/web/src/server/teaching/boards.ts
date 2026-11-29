/**
 * School, university and online-teaching boards on Recruitee and Personio (and, below, on four more platforms), two applicant-tracking systems whose
 * published jobs are public with no key (Recruitee `/api/offers/`, Personio `/xml`). The connectors are shared
 * (`server/jobslake/recruitee.ts`, `personio.ts`); Teaching lists only the boards it has checked, and keeps only posts
 * whose title says they are teaching posts.
 *
 * Checked live 2026-11-05: each board answers and has teaching-titled posts. A board that later fails is skipped, so a
 * stale entry costs nothing. Add more by finding the school's own board address (`{slug}.recruitee.com`,
 * `{slug}.jobs.personio.de`); never add one you haven't opened.
 */
import type { Job } from "@/domain/jobs/types";
import type { SearchCriteria } from "@/server/jobs/providers";
import { fetchAtsBoards, type AtsBoard } from "@/server/jobslake/ats";
import { fetchPersonio } from "@/server/jobslake/personio";
import { fetchRecruitee } from "@/server/jobslake/recruitee";
import { isTeachingTitle } from "@/modules/teaching/domain";

/** A board's domain is for its logo; empty where the school's own site couldn't be confirmed (the logo falls back to its initial). */
export const TEACHING_RECRUITEE_BOARDS = [
  { slug: "berlinmetropolitanschool", company: "Berlin Metropolitan School", domain: "" },
  { slug: "novakidteachers", company: "Novakid", domain: "novakid.com" },
  { slug: "brighterly", company: "Brighterly", domain: "brighterly.com" },
];

export const TEACHING_PERSONIO_BOARDS = [
  { slug: "bis", company: "Bavarian International School", domain: "bis-school.com" },
  { slug: "bbis", company: "Berlin Brandenburg International School", domain: "bbis.de" },
  { slug: "schiller-international-university", company: "Schiller International University", domain: "schiller.edu" },
];

export const fetchTeachingRecruitee = (sourceId: string, c: SearchCriteria): Promise<Job[]> => fetchRecruitee(sourceId, c, (o) => isTeachingTitle(o.title), TEACHING_RECRUITEE_BOARDS);
export const fetchTeachingPersonio = (sourceId: string, c: SearchCriteria): Promise<Job[]> => fetchPersonio(sourceId, c, (p) => isTeachingTitle(p.name), TEACHING_PERSONIO_BOARDS);

/**
 * School networks, tutoring programmes and teaching companies whose own job boards are public with no key, on
 * Greenhouse, Lever, Ashby and SmartRecruiters (the shared connectors in `server/jobslake/ats.ts`). Checked live
 * 2026-11-29: each board answered and had teaching-titled posts (the count beside it). Terms pending: confirm each
 * platform's public job-board terms allow reuse. A board that later fails is skipped; never add one you haven't opened.
 */
export const TEACHING_ATS_BOARDS: AtsBoard[] = [
  { platform: "smartrecruiters", slug: "KIPP", company: "KIPP Public Schools", domain: "kipp.org" }, // 562 posts, 58 of the first 100 teaching
  { platform: "smartrecruiters", slug: "UncommonSchools", company: "Uncommon Schools", domain: "uncommonschools.org" }, // 62
  { platform: "greenhouse", slug: "achievementfirst", company: "Achievement First", domain: "achievementfirst.org" }, // 103
  { platform: "greenhouse", slug: "edmentum", company: "Edmentum", domain: "edmentum.com" }, // 14, virtual teachers
  { platform: "greenhouse", slug: "DemocracyPrepPublicSchools", company: "Democracy Prep Public Schools", domain: "democracyprep.org" }, // 12
  { platform: "greenhouse", slug: "sagaeducation", company: "Saga Education", domain: "sagaeducation.org" }, // 8, maths tutors
  { platform: "greenhouse", slug: "harlemvillageacademies", company: "Harlem Village Academies", domain: "harlemvillageacademies.org" }, // 4
  { platform: "greenhouse", slug: "ixllearning", company: "IXL Learning", domain: "ixllearning.com" }, // 3, language tutors
  { platform: "lever", slug: "rocketship", company: "Rocketship Public Schools", domain: "rocketshipschools.org" }, // 48
  { platform: "lever", slug: "masterycharter", company: "Mastery Schools", domain: "masterycharter.org" }, // 34
  { platform: "lever", slug: "kippsocal", company: "KIPP SoCal Public Schools", domain: "kippsocal.org" }, // 14
  { platform: "ashby", slug: "stepful", company: "Stepful", domain: "stepful.com" }, // 25, healthcare instructors
  { platform: "ashby", slug: "primer", company: "Primer", domain: "" }, // 6, microschool teachers
  { platform: "ashby", slug: "preply", company: "Preply", domain: "preply.com" }, // 5
];

export async function fetchTeachingAts(sourceId: string, c: SearchCriteria): Promise<{ jobs: Job[]; warnings: string[] }> {
  const r = await fetchAtsBoards(TEACHING_ATS_BOARDS, c, "normal", sourceId);
  return { jobs: r.jobs.filter((j) => isTeachingTitle(j.title)), warnings: r.failures.length ? [`${r.failures.length} of ${TEACHING_ATS_BOARDS.length} school boards didn't answer.`] : [] };
}
