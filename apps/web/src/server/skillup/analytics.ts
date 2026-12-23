import { courseAnalytics, NOTHING_LEARNED, skillUpAnalytics, type CourseAnalytics, type ListedCourse, type MemberLearning, type Period, type SkillUpAnalytics } from "@/domain/skills/analytics";
import { accessOf, hasLessons, inOrder, withSetting } from "@/domain/skills/courseControl";
import { isAdminEmail } from "../jobslake/access";
import { stateStore, type AnyStoreName } from "../state";
import { getSupabaseAdmin } from "../supabase";
import { adminControl } from "./catalogue";
import { mediaKeys } from "./courseMedia";
import { COURSES } from "./courses";
import { studyPack } from "./study";

/**
 * Admin → Courses → Analytics. The one place that reads Skill Up's records across members, only for a platform admin
 * and only to count: names, emails, answers and certificates' names are never read out of the documents, and what leaves
 * here are totals. Admins' own learning and the automatic tests' accounts are left out unless asked for.
 */
const KEEP_MS = 60_000;
const PAGE = 1000;
interface Everyone {
  members: { learning: MemberLearning; staff: boolean }[];
  accounts: number;
  staff: number;
}
let kept: { at: number; everyone: Everyone } | null = null;
export const forgetAnalyticsForTests = () => {
  kept = null;
};

type Doc = Record<string, unknown>;
/** For each member with this document, only the parts named (a path inside it, by the name it gets here). */
async function parts(store: AnyStoreName, want: Record<string, string[]>): Promise<Map<string, Doc>> {
  const out = new Map<string, Doc>();
  const sb = getSupabaseAdmin();
  if (!sb) {
    for (const t of await stateStore.listTenants(store, Number.MAX_SAFE_INTEGER)) {
      const state = (await stateStore.get(t, store))?.state;
      out.set(t, Object.fromEntries(Object.entries(want).map(([k, path]) => [k, path.reduce<unknown>((v, p) => (v as Doc | undefined)?.[p], state)])));
    }
    return out;
  }
  const columns = ["tenant_id", ...Object.entries(want).map(([k, path]) => `${k}:state->${path.join("->")}`)].join(", ");
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await sb.from("app_state").select(columns).eq("store", store).order("tenant_id").range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not read ${store}: ${error.message}`);
    const rows = (data ?? []) as unknown as ({ tenant_id: string } & Doc)[];
    for (const { tenant_id, ...rest } of rows) out.set(tenant_id, rest);
    if (rows.length < PAGE) return out;
  }
}

/** Every account, and which are ours: platform admins and the automatic tests'. */
async function accounts(): Promise<{ all: Set<string>; staff: Set<string> } | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  const all = new Set<string>();
  const staff = new Set<string>();
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`Could not list accounts: ${error.message}`);
    for (const u of data.users) {
      if (/^wj-e2e-.*@example\.com$/i.test(u.email ?? "")) continue;
      all.add(u.id);
      if (u.email && isAdminEmail(u.email)) staff.add(u.id);
    }
    if (data.users.length < PAGE) return { all, staff };
  }
}

const list = <T,>(v: unknown, ok: (x: unknown) => x is T): T[] => (Array.isArray(v) ? v.filter(ok) : []);
const text = (x: unknown): x is string => typeof x === "string";
const record = <T,>(v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, T>;
const dated = (x: unknown): x is { slug: string; at: string } => text((x as Doc | null)?.slug) && text((x as Doc).at);

async function everyone(): Promise<Everyone> {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.everyone;
  const [career, study, log, who] = await Promise.all([
    parts("wj.career", { watched: ["state", "courseLessonsWatched"], last: ["state", "courseLastLessons"], path: ["state", "learningPath"], paused: ["state", "coursesPaused"], saved: ["state", "skillUpSaved"], interests: ["state", "coursePrefs", "interests"] }),
    parts("wj.study", { results: ["results"], log: ["log"], asked: ["asked"], certificates: ["certificates"] }),
    parts("wj.learnlog", { days: ["days"] }),
    accounts(),
  ]);
  const ids = [...new Set([...career.keys(), ...study.keys(), ...log.keys()])].filter((id) => !who || who.all.has(id));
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
    };
    return { learning, staff: !!who?.staff.has(id) };
  });
  const result = { members, accounts: who?.all.size ?? ids.length, staff: who?.staff.size ?? 0 };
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

/** One course's; null when there is no such course. */
export async function readCourseAnalytics(slug: string, withStaff: boolean): Promise<CourseAnalytics | null> {
  const course = (await listed()).find((c) => c.slug === slug);
  if (!course) return null;
  const [e, keys] = await Promise.all([everyone(), mediaKeys()]);
  // Without its questions the figures still stand.
  const pack = keys ? await studyPack(slug, keys).catch(() => null) : null;
  return courseAnalytics(course, counted(e, withStaff), pack);
}
