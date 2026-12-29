import { courseAnalytics, NOTHING_LEARNED, skillUpAnalytics, type CourseAnalytics, type ListedCourse, type MemberLearning, type Period, type SkillUpAnalytics } from "@/domain/skills/analytics";
import { readShareLog } from "@/domain/skills/sharing";
import { accessOf, hasLessons, inOrder, withSetting } from "@/domain/skills/courseControl";
import { isAdminEmail } from "../jobslake/access";
import { getSupabaseAdmin } from "../supabase";
import { parts, type Doc } from "./across";
import { adminControl } from "./catalogue";
import { mediaKeys } from "./courseMedia";
import { COURSES } from "./courses";
import { studyPack } from "./study";

/**
 * Admin → Courses → Analytics. The one place that reads Skill Up's records across members, only for a platform admin
 * and only to count: names, emails, answers and certificates' names are never read out of the documents, and what leaves
 * here are totals. Test accounts and our own development accounts are never counted; admins only when asked for.
 */
const KEEP_MS = 60_000;
const PAGE = 1000;
interface Everyone {
  members: { learning: MemberLearning; staff: boolean }[];
  accounts: number;
  staff: number;
  /** Whether an account is in the figures without admins: not ours, not a test one, not an admin's. */
  counts: (tenant: string) => boolean;
}
let kept: { at: number; everyone: Everyone } | null = null;
export const forgetAnalyticsForTests = () => {
  kept = null;
};

/** Every account that counts, and which are platform admins'. Our other accounts are left out by the one rule for all our numbers (migrations 0075 and 0076). */
async function accounts(): Promise<{ all: Set<string>; staff: Set<string> } | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const { data: ours, error: unread } = await sb.rpc("left_out_accounts");
  // Never figures that quietly include our own accounts.
  if (unread) throw new Error(`Could not read which accounts are ours: ${unread.message}`);
  const leftOut = new Set((ours ?? []) as string[]);
  const all = new Set<string>();
  const staff = new Set<string>();
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`Could not list accounts: ${error.message}`);
    for (const u of data.users) {
      const admin = !!u.email && isAdminEmail(u.email);
      if (/^wj-e2e-.*@example\.com$/i.test(u.email ?? "") || (leftOut.has(u.id) && !admin)) continue;
      all.add(u.id);
      if (admin) staff.add(u.id);
    }
    if (data.users.length < PAGE) return { all, staff };
  }
}

const list = <T,>(v: unknown, ok: (x: unknown) => x is T): T[] => (Array.isArray(v) ? v.filter(ok) : []);
const text = (x: unknown): x is string => typeof x === "string";
const record = <T,>(v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, T>;
const dated = (x: unknown): x is { slug: string; at: string } => text((x as Doc | null)?.slug) && text((x as Doc).at);

async function everyone(fresh = false): Promise<Everyone> {
  if (!fresh && kept && Date.now() - kept.at < KEEP_MS) return kept.everyone;
  const [career, study, log, shares, who] = await Promise.all([
    parts("wj.career", { watched: ["state", "courseLessonsWatched"], last: ["state", "courseLastLessons"], path: ["state", "learningPath"], paused: ["state", "coursesPaused"], saved: ["state", "skillUpSaved"], interests: ["state", "coursePrefs", "interests"] }),
    parts("wj.study", { results: ["results"], log: ["log"], asked: ["asked"], certificates: ["certificates"] }),
    parts("wj.learnlog", { days: ["days"] }),
    parts("wj.courseshares", { sent: ["sent"], got: ["got"] }),
    accounts(),
  ]);
  const ids = [...new Set([...career.keys(), ...study.keys(), ...log.keys(), ...shares.keys()])].filter((id) => !who || who.all.has(id));
  const members = ids.map((id) => {
    const c = career.get(id) ?? {};
    const s = study.get(id) ?? {};
    const learning: MemberLearning = {
      ...NOTHING_LEARNED,
      watched: list(c.watched, text),
      last: record(c.last),
      path: list(c.path, text),
      paused: list(c.paused, text),
      saved: list(c.saved, (x): x is { name: string } => text((x as Doc | null)?.name)).map((x) => x.name),
      interests: list(c.interests, text) as MemberLearning["interests"],
      results: record(s.results),
      log: list(s.log, dated) as MemberLearning["log"],
      asked: record(s.asked),
      certificates: list(s.certificates, dated).map(({ slug, at }) => ({ slug, at })),
      days: record(log.get(id)?.days),
      shares: readShareLog(shares.get(id)),
    };
    return { learning, staff: !!who?.staff.has(id) };
  });
  const result = { members, accounts: who?.all.size ?? ids.length, staff: who?.staff.size ?? 0, counts: (t: string) => !who || (who.all.has(t) && !who.staff.has(t)) };
  kept = { at: Date.now(), everyone: result };
  return result;
}

async function listed(): Promise<ListedCourse[]> {
  const control = await adminControl();
  return inOrder(COURSES, control.order)
    .map((c) => ({ ...withSetting(c, control.courses[c.slug]), open: accessOf(c, control.courses[c.slug]) !== "hidden" }))
    .filter(hasLessons);
}
const counted = (e: Everyone, withStaff: boolean) => e.members.filter((m) => withStaff || !m.staff).map((m) => m.learning);

export async function readAnalytics(days: Period, withStaff: boolean): Promise<SkillUpAnalytics> {
  const [e, courses] = await Promise.all([everyone(), listed()]);
  return skillUpAnalytics(courses, counted(e, withStaff), e.accounts - (withStaff ? 0 : e.staff), days);
}

/** What the totals for the WonderApps dashboard are worked out from (totals.ts), admins left out. Read now, never from the minute kept for the admin page. Server only: it lets nothing out itself. */
export async function countedLearning() {
  const [e, courses] = await Promise.all([everyone(true), listed()]);
  return { courses, members: counted(e, false), accounts: e.accounts - e.staff, counts: e.counts };
}

/** One course's; null when there is no such course. */
export async function readCourseAnalytics(slug: string, withStaff: boolean): Promise<CourseAnalytics | null> {
  const course = (await listed()).find((c) => c.slug === slug);
  if (!course) return null;
  const [e, keys] = await Promise.all([everyone(), mediaKeys()]);
  // Without its questions the figures still stand.
  const pack = keys ? await studyPack(slug, keys).catch(() => null) : null;
  return courseAnalytics(course, counted(e, withStaff), pack);
}
