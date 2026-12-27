import { MODULES } from "@/modules/registry";
import { lessonsOf, type Course } from "@/domain/skills/courses";
import { courseFacts } from "@/domain/skills/courseCatalogue";
import type { ReplyLink } from "@/domain/wonder/reply";

/**
 * The pages an Ask Wonder answer may link to (owner, 2026-12-27: "give reference to other links in the application if
 * available"). A model only names ids from this list; the label and the address are always ours, so a link can't be made up.
 */
const PLACES: ReplyLink[] = [
  { id: "interviews", label: "Interview practice", hint: "Practice tests, flashcards and mock interviews, for a job in your Pipeline", href: "/app/interview-prep" },
  { id: "pipeline", label: "Pipeline", hint: "Track your applications, interviews and offers", href: "/app/applications" },
  { id: "calendar", label: "Calendar", hint: "Your interviews and follow-ups", href: "/app/calendar" },
  { id: "resume", label: "My Resume", hint: "Build and tailor your résumé", href: "/app/resume-studio" },
  { id: "career-profile", label: "Career Profile", hint: "Your skills, experience, goal, and pay and place wanted", href: "/app/career-dna" },
  { id: "skills", label: "Skills to build", hint: "What your matching jobs ask for", href: "/app/skill-up/skills" },
  { id: "courses", label: "Skill Up", hint: "All courses", href: "/app/skill-up" },
  { id: "network", label: "Network", hint: "Connect with other members", href: "/app/network" },
  { id: "communities", label: "Communities", hint: "Ask and discuss with people in your field", href: "/app/network/communities" },
  { id: "portfolio", label: "Portfolio", hint: "A page that shows your work", href: "/app/network/portfolio" },
  { id: "recruiters", label: "Recruiters", hint: "Let companies find you", href: "/app/recruiters" },
  { id: "scheduled", label: "Scheduled searches", hint: "Have Wonder look for jobs on its own", href: "/app/automation/settings#scheduled" },
  { id: "hiring", label: "Hiring", hint: "Post jobs and hire people", href: "/app/hiring" },
];

/** The pages every member can open: the shared ones, and Find in each module that is live. */
export const answerPlaces = (): ReplyLink[] => [...MODULES.filter((m) => m.status === "live").map((m) => ({ id: `find-${m.id}`, label: m.label, hint: m.hint, href: m.routes.find })), ...PLACES];

const STOP = new Set("am an as at be by do go he if in is it me my no of on or so to up us we about after also and any are ask been before best can come could did does doing for find from get give good handle have help how into know learn like make many me mean more most much need new not one other out should some start tell than that the their them then there they thing this use used want was way ways were what when where which who why will with work would you your".split(" "));
const termsOf = (s: string) => [...new Set(s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length > 1 && !STOP.has(w)))];

/** The same word in another form ("negotiate", "negotiation"); short words only as they are, or with an s. */
function sameWord(a: string, b: string): boolean {
  if (a === b || `${a}s` === b || `${b}s` === a) return true;
  const short = Math.min(a.length, b.length);
  if (short < 5) return false;
  let i = 0;
  while (i < short && a[i] === b[i]) i++;
  return i >= Math.max(5, short - 2);
}

/** The few courses whose title, skills or lessons share the question's words, rarest words first: for a model to choose from, or none. */
export function coursesAbout(courses: readonly Course[], question: string, max = 6): ReplyLink[] {
  const terms = termsOf(question);
  if (!terms.length) return [];
  const read = courses.map((c) => ({ course: c, own: termsOf([c.title, ...c.skills].join(" ")), lessons: termsOf(lessonsOf(c).map((l) => l.title).join(" ")) }));
  const score = new Map<Course, number>();
  for (const t of terms) {
    const hits = read.flatMap((r) => (r.own.some((w) => sameWord(w, t)) ? [{ c: r.course, by: 3 }] : r.lessons.some((w) => sameWord(w, t)) ? [{ c: r.course, by: 2 }] : []));
    for (const h of hits) score.set(h.c, (score.get(h.c) ?? 0) + h.by * Math.log(1 + courses.length / hits.length));
  }
  return [...score]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([c]) => ({ id: `course-${c.slug}`, label: c.title, hint: `Course · ${courseFacts(c)}`, href: `/app/skill-up/courses/${c.slug}` }));
}
