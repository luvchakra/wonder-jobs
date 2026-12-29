import { revalidatePath } from "next/cache";
import { accessNote, cleanControl, cleanSetting, forSale, hasLessons, inOrder, mayOpen, withSetting, type CourseControl, type CourseSetting } from "@/domain/skills/courseControl";
import { cleanCoupons, COUPON_CODE, couponCode, freeLessons, priceNow, COURSE_CURRENCY, type CourseOffer } from "@/domain/skills/coursePrice";
import { lessonsOf, needsVideos, type Course, type CourseLesson } from "@/domain/skills/courses";
import { planAtLeast, type PaidPlanId } from "@/domain/billing/plans";
import type { Session } from "../auth";
import { razorpayConfig, razorpayMode } from "../billing/config";
import { loadBillingKeys } from "../billing/credentials";
import { getPlansConfig, PLATFORM_TENANT } from "../billing/plansConfig";
import { tenantPlan } from "../billing/service";
import { isAdminSession } from "../jobslake/access";
import { stateStore } from "../state";
import { getSupabaseAdmin } from "../supabase";
import { COURSES } from "./courses";
import { mediaKeys } from "./courseMedia";
import { boughtBy } from "./purchaseStore";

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
 * The courses this person may open, as the admin set them and as they paid for. Every route that gives out anything of
 * a course asks this, or `lessonOpenTo` for a single lesson. Null when the settings can't be read.
 */
export async function coursesOpenTo(session: Session, all: readonly Course[] = COURSES): Promise<Course[] | null> {
  return (await coursesListedFor(session, all))?.filter((c) => !c.locked) ?? null;
}

/** One lesson this person may open: any of an open course's, or a free one of a course for sale. */
export async function lessonOpenTo(session: Session, slug: unknown, id: unknown): Promise<{ course: Course; lesson: CourseLesson } | null> {
  const course = (await coursesListedFor(session))?.find((c) => c.slug === slug);
  const lesson = course && lessonsOf(course).find((l) => l.id === id);
  if (!course || !lesson || (course.locked && !course.offer?.free.includes(lesson.id))) return null;
  return { course, lesson };
}

/**
 * The courses this person sees listed: those they may open, and those for sale (`locked`: a title, a price and the
 * free lessons, nothing more). Members: those with videos only once the video storage is set up (a course whose videos
 * can't play is not offered). A platform admin: every one, open, each saying who else sees it.
 */
export async function coursesListedFor(session: Session, all: readonly Course[] = COURSES): Promise<Course[] | null> {
  let control: CourseControl;
  try {
    control = await courseControl();
  } catch {
    return null;
  }
  const listed = inOrder(all, control.order).map((c) => ({ own: c, set: control.courses[c.slug], shown: withSetting(c, control.courses[c.slug]) }));
  const offers = await offersFor(control, isAdminSession(session));
  const bought = control.sold ? await purchasesOf(session.tenantId) : undefined;
  if (isAdminSession(session)) {
    const plans = (await getPlansConfig()).plans;
    return listed.map(({ own, set, shown }) => {
      const note = accessNote(own, set, (p) => plans[p].label);
      const offer = offers(shown, own, set);
      return { ...shown, ...(offer ? { offer } : {}), ...(bought?.has(own.slug) ? { bought: true as const } : {}), ...(note ? { note } : {}), ...(note && !offer ? { limited: true as const } : {}) };
    });
  }
  const storage = !!(await mediaKeys());
  // The plan is looked up only when a course asks for one, and an unknown plan opens nothing.
  const plans: PaidPlanId[] = listed.some(({ set }) => set?.access === "plan" || set?.pricing?.plan) ? await plansOf(session.tenantId) : [];
  return listed.flatMap(({ own, set, shown }) => {
    if (!hasLessons(shown) || !(storage || !needsVideos(own))) return [];
    const offer = offers(shown, own, set);
    const open = mayOpen(own, set, { email: session.email, plans, bought });
    if (!open) return offer ? [{ ...shown, offer, locked: true as const }] : [];
    return [{ ...shown, ...(bought?.has(own.slug) ? { bought: true as const } : {}), ...(offer || mayOpen(own, set, ANYONE) ? {} : { limited: true as const }) }];
  });
}

/** What each course for sale costs now. Payments are looked up only when one is. */
async function offersFor(control: CourseControl, admin: boolean): Promise<(shown: Course, own: Course, set: CourseSetting | undefined) => CourseOffer | undefined> {
  if (!Object.values(control.courses).some((s) => s.access === "buy")) return () => undefined;
  await loadBillingKeys();
  const cfg = razorpayConfig();
  const canBuy = !!cfg && (admin || razorpayMode(cfg.keyId) === "live");
  const plans = (await getPlansConfig()).plans;
  return (shown, own, set) => {
    if (!forSale(own, set)) return undefined;
    const p = set.pricing;
    return { ...priceNow(p), currency: COURSE_CURRENCY, free: freeLessons(shown, p), ...(p.plan ? { plan: plans[p.plan].label } : {}), canBuy };
  };
}

/** When it can't be read, nothing counts as bought: a course stays closed, and buying it asks again before any payment. */
async function purchasesOf(tenantId: string): Promise<Set<string>> {
  try {
    return await boughtBy(tenantId);
  } catch (e) {
    console.error("[skill-up] purchases unreadable:", e instanceof Error ? e.message : "unknown");
    return new Set();
  }
}

/** A member with no plan whom nobody chose: what they may open, everyone may. */
const ANYONE = { plans: [] };

/** The courses every member sees listed (free, or for sale with its price), for a link anyone can be sent (`/s/skillup/<id>`). Null when the settings can't be read. */
export async function coursesOpenToAll(all: readonly Course[] = COURSES): Promise<Course[] | null> {
  let control: CourseControl;
  try {
    control = await courseControl();
  } catch {
    return null;
  }
  const storage = !!(await mediaKeys());
  const offers = await offersFor(control, false);
  return all.flatMap((c) => {
    const set = control.courses[c.slug];
    const shown = withSetting(c, set);
    if (!hasLessons(shown) || !(storage || !needsVideos(c))) return [];
    if (mayOpen(c, set, ANYONE)) return [shown];
    const offer = offers(shown, c, set);
    return offer ? [{ ...shown, offer, locked: true as const }] : [];
  });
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

/** The courses' public pages and the site map are kept between visits: a course closed here goes from them at once. */
function remakePublicPages() {
  try {
    revalidatePath("/courses");
    revalidatePath("/courses/[slug]", "page");
    revalidatePath("/sitemap.xml");
  } catch (e) {
    // Outside a request (a script, a unit test) Next keeps no pages.
    console.warn("[skill-up] public pages not remade now, within the hour:", e instanceof Error ? e.message.slice(0, 120) : "unknown");
  }
}

async function change(edit: (c: CourseControl) => CourseControl): Promise<CourseControl> {
  const control = cleanControl(edit(await readControl()));
  await stateStore.put(PLATFORM_TENANT, STORE, control);
  kept = { at: Date.now(), control };
  remakePublicPages();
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
  priced(raw, s);
  return change((c) => ({ ...c, courses: { ...c.courses, [at]: s }, ...(s.access === "buy" ? { sold: true as const } : {}) }));
}

/** A price that can't be read would hide the course; say so instead of saving that. */
function priced(raw: unknown, s: CourseSetting) {
  if ((raw as { access?: unknown } | null)?.access === "buy" && s.access !== "buy") throw new CourseControlError("Enter a price in whole rupees, from ₹1 to ₹1,00,000.");
}

/** The codes that lower prices, replacing those there were. */
export async function saveCoupons(raw: unknown): Promise<CourseControl> {
  const given = Array.isArray(raw) ? (raw as { code?: unknown }[]) : null;
  const coupons = cleanCoupons(raw);
  if (!given || coupons.length !== given.length) {
    const bad = given?.find((c) => !COUPON_CODE.test(couponCode(c?.code)));
    throw new CourseControlError(bad ? "A code is 3 to 24 letters, numbers or hyphens." : "Each code needs a different name and 1 to 99 percent off.");
  }
  const slugs = coupons.flatMap((c) => c.courses ?? []);
  if (slugs.length) known([...new Set(slugs)]);
  return change((c) => ({ ...c, coupons }));
}

/** The same access for several courses; the rest of what each has is left as it is. */
export async function saveAccess(slugs: unknown, raw: unknown): Promise<CourseControl> {
  const list = known(slugs);
  const clean = cleanSetting(raw);
  priced(raw, clean);
  const { access, plan, people, pricing } = clean;
  if (!access) throw new CourseControlError("Choose who can open them.");
  if (access === "people" && !people?.length) throw new CourseControlError("Add at least one email address.");
  return change((c) => ({ ...c, courses: { ...c.courses, ...Object.fromEntries(list.map((s) => [s, { ...c.courses[s], access, plan, people, pricing }] as [string, CourseSetting])) }, ...(access === "buy" ? { sold: true as const } : {}) }));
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

