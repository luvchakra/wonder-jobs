import { accessNote, cleanControl, cleanSetting, hasLessons, inOrder, mayOpen, withSetting, type CourseControl, type CourseSetting } from "@/domain/skills/courseControl";
import { isWritten, lessonsOf, type Course } from "@/domain/skills/courses";
import { planAtLeast, type PaidPlanId } from "@/domain/billing/plans";
import type { Session } from "../auth";
import { getPlansConfig, PLATFORM_TENANT } from "../billing/plansConfig";
import { tenantPlan } from "../billing/service";
import { isAdminSession } from "../jobslake/access";
import { stateStore } from "../state";
import { getSupabaseAdmin } from "../supabase";
import { COURSES } from "./courses";
import { mediaKeys } from "./courseMedia";

/**
 * The one place that decides which Skill Up courses a member may open (Admin → Courses sets it, `courseControl.ts`
 * holds the rules). Every course route asks here, so a course closed to someone is closed to its videos, text, quizzes
 * and downloads too.
 */
const STORE = "wj.courses" as const;
const KEEP_MS = 30_000;
let kept: { at: number; control: CourseControl } | null = null;
export const forgetControl = () => {
  kept = null;
};

const readControl = async (): Promise<CourseControl> => cleanControl((await stateStore.get(PLATFORM_TENANT, STORE))?.state);

/** The settings in force, at most half a minute old. When they can't be read, the last ones known; with none known it throws, because guessing could open a course the admin closed. */
export async function courseControl(): Promise<CourseControl> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.control;
  try {
    kept = { at: Date.now(), control: await readControl() };
  } catch (e) {
    console.error("[skill-up] course settings unreadable:", e instanceof Error ? e.message : "unknown");
    if (!kept) throw e;
  }
  return kept.control;
}

/**
 * The courses this person may open, as the admin set them. Members: open ones, those with videos only once the video
 * storage is set up (a course whose videos can't play is not offered). A platform admin: every one, each saying who else
 * sees it. Null when the settings can't be read.
 */
export async function coursesOpenTo(session: Session, all: readonly Course[] = COURSES): Promise<Course[] | null> {
  let control: CourseControl;
  try {
    control = await courseControl();
  } catch {
    return null;
  }
  const listed = inOrder(all, control.order).map((c) => ({ own: c, set: control.courses[c.slug], shown: withSetting(c, control.courses[c.slug]) }));
  if (isAdminSession(session)) {
    const plans = (await getPlansConfig()).plans;
    return listed.map(({ own, set, shown }) => {
      const note = accessNote(own, set, (p) => plans[p].label);
      return note ? { ...shown, note, limited: true as const } : shown;
    });
  }
  const storage = !!(await mediaKeys());
  // The plan is looked up only when a course asks for one, and an unknown plan opens nothing.
  const plans: PaidPlanId[] = listed.some(({ set }) => set?.access === "plan") ? await plansOf(session.tenantId) : [];
  return listed.filter(({ own, set, shown }) => hasLessons(shown) && (storage || isWritten(own)) && mayOpen(own, set, { email: session.email, plans })).map(({ own, set, shown }) => (mayOpen(own, set, ANYONE) ? shown : { ...shown, limited: true as const }));
}

/** A member with no plan whom nobody chose: what they may open, everyone may. */
const ANYONE = { plans: [] };

/** The courses open to every member, for a link anyone can be sent (`/s/skillup/<id>`). Null when the settings can't be read. */
export async function coursesOpenToAll(all: readonly Course[] = COURSES): Promise<Course[] | null> {
  let control: CourseControl;
  try {
    control = await courseControl();
  } catch {
    return null;
  }
  const storage = !!(await mediaKeys());
  return all.filter((c) => (storage || isWritten(c)) && mayOpen(c, control.courses[c.slug], ANYONE)).map((c) => withSetting(c, control.courses[c.slug])).filter(hasLessons);
}

async function plansOf(tenantId: string): Promise<PaidPlanId[]> {
  try {
    const { plan } = await tenantPlan(tenantId);
    return (["pro", "max"] as const).filter((p) => planAtLeast(plan, p));
  } catch (e) {
    console.error("[skill-up] plan unreadable:", e instanceof Error ? e.message : "unknown");
    return [];
  }
}

/* ---- Admin → Courses. Each change is read, made and saved afresh, so one course's save never undoes another's. ---- */

export class CourseControlError extends Error {}

async function change(edit: (c: CourseControl) => CourseControl): Promise<CourseControl> {
  const control = cleanControl(edit(await readControl()));
  await stateStore.put(PLATFORM_TENANT, STORE, control);
  kept = { at: Date.now(), control };
  return control;
}
const known = (slugs: unknown): string[] => {
  const list = Array.isArray(slugs) ? [...new Set(slugs)].filter((s): s is string => COURSES.some((c) => c.slug === s)) : [];
  if (!list.length || list.length !== (slugs as unknown[]).length) throw new CourseControlError("One of those courses doesn't exist any more. Reload the page.");
  return list;
};

export const adminControl = readControl;

/** One course's settings, replacing those it had. What matches the course's own words isn't kept, so a later correction to the course still shows. */
export async function saveCourse(slug: unknown, raw: unknown): Promise<CourseControl> {
  const [at] = known([slug]);
  const course = COURSES.find((c) => c.slug === at)!;
  const s = cleanSetting(raw);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of ["title", "summary", "area", "level", "interests", "skills"] as const) if (same(s[k], course[k])) delete s[k];
  if (s.lessonsOff) {
    s.lessonsOff = lessonsOf(course).map((l) => l.id).filter((id) => s.lessonsOff!.includes(id));
    if (s.lessonsOff.length === lessonsOf(course).length) throw new CourseControlError("Keep at least one lesson on, or hide the course.");
  }
  if (s.access === "people" && !s.people?.length) throw new CourseControlError("Add at least one email address.");
  return change((c) => ({ ...c, courses: { ...c.courses, [at]: s } }));
}

/** The same access for several courses; the rest of what each has is left as it is. */
export async function saveAccess(slugs: unknown, raw: unknown): Promise<CourseControl> {
  const list = known(slugs);
  const { access, plan, people } = cleanSetting(raw);
  if (!access) throw new CourseControlError("Choose who can open them.");
  if (access === "people" && !people?.length) throw new CourseControlError("Add at least one email address.");
  return change((c) => ({ ...c, courses: { ...c.courses, ...Object.fromEntries(list.map((s) => [s, { ...c.courses[s], access, plan, people }] as [string, CourseSetting])) } }));
}

export async function saveOrder(slugs: unknown): Promise<CourseControl> {
  const order = known(slugs);
  return change((c) => ({ ...c, order }));
}

/* ---- The emails an admin listed are personal data: the account's export says which courses, and erasure takes them off. ---- */

/** Throws when the account can't be read, so an erasure stops instead of leaving the address behind. */
async function emailOf(tenantId: string): Promise<string | undefined> {
  const sb = getSupabaseAdmin();
  if (!sb) return undefined;
  const { data, error } = await sb.auth.admin.getUserById(tenantId);
  if (error && !/not found/i.test(error.message)) throw new Error(error.message);
  return data?.user?.email?.toLowerCase();
}

export async function exportCourseInvites(tenantId: string): Promise<unknown> {
  const email = await emailOf(tenantId);
  if (!email) return { courses: [] };
  const { courses } = await readControl();
  return { courses: Object.entries(courses).filter(([, s]) => s.people?.includes(email)).map(([slug]) => COURSES.find((c) => c.slug === slug)?.title ?? slug) };
}
export async function eraseCourseInvites(tenantId: string): Promise<void> {
  const email = await emailOf(tenantId);
  if (!email) return;
  if (!Object.values((await readControl()).courses).some((s) => s.people?.includes(email))) return;
  await change((c) => ({ ...c, courses: Object.fromEntries(Object.entries(c.courses).map(([slug, s]) => [slug, s.people ? { ...s, people: s.people.filter((p) => p !== email) } : s])) }));
}

