import { randomBytes } from "node:crypto";
import { test, type Page } from "@playwright/test";
import { PRIVACY_NOTICE_VERSION } from "../../src/content/privacy";
import { defaultPolicy, POLICY_VERSION, type AutomationPolicy } from "../../src/domain/automation/policy";
import type { LastLessons } from "../../src/domain/skills/learningPath";
import { SEED_DNA } from "../../src/testing/sample/seed";
import { sampleDocs } from "./sampleDocs";

/**
 * A signed-in candidate with history, for journeys that need one without a real account: the account WonderWorks'
 * product demo used to show, now only here. Nothing in the product serves it. The web server these specs run
 * against has no Supabase (local mode), so the browser is "signed in" by the cookie the proxy would have set, and
 * its stores start from the documents below — written through the stores' own `partialize`, so they are exactly
 * what the product would have saved. Searches answer from the same sample postings (WJ_E2E_FIXTURE_JOBS, set by
 * playwright.config.ts) through the real WorksLake path.
 */

export interface SampleOptions {
  /** Hold every search this long before it starts, so a test can pause or stop it while it runs. */
  latencyMs?: number;
  /** Start without the sample history: a brand-new, onboarded-less account. */
  empty?: boolean;
  /** The plan to test on (no payment: the pre-launch testing-plan switch). Max unless said, so no limit gets in a journey's way. */
  plan?: "free" | "pro" | "max";
  /**
   * Automation choices this candidate saved (Automation's per-capability settings), on top of the defaults. Saved on
   * the server, where the helper's decisions are read, and the page reloads so the app shows the same.
   */
  automation?: Partial<AutomationPolicy>;
  /** Where a sample job's Apply leads instead (job id → address). */
  applyUrls?: Record<string, string>;
  /** The site's address, needed only outside a Playwright test (scripts/*.mjs), where there is no project to read it from. */
  baseURL?: string;
  /** Work history to have instead of the sample's, from the first page on. */
  experience?: (sample: Experience[]) => Experience[];
  /** Skill Up as this candidate left it: lessons finished ("<course>/<lesson>"), the lesson last opened in each course, the learning path, and the last searches. */
  learning?: { courseLessonsWatched?: string[]; courseLastLessons?: LastLessons; learningPath?: string[]; recentCourseSearches?: string[] };
}
type Experience = NonNullable<typeof SEED_DNA.history>["experience"][number];

/** What the sample candidate's saved jobs and applications refer to, for specs that assert on them. */
export const SAMPLE = { name: SEED_DNA.name, savedJobIds: ["job_google_pm", "job_amazon_growth", "job_airbnb_pm"] } as const;

/**
 * Signs a fresh browser context in as the sample candidate (or, with `empty`, as a new account with nothing) and
 * opens `next`. Each call is its own account: nothing carries over between tests.
 */
export async function openApp(page: Page, next = "/app", opts: SampleOptions = {}): Promise<{ userId: string }> {
  const userId = `u-e2e-${randomBytes(6).toString("hex")}`;
  const seed = opts.empty ? {} : { ...sampleDocs() };
  if (opts.experience) {
    const career = JSON.parse(seed["wj.career"]) as { state: { dna: { history: { experience: Experience[] } } } };
    career.state.dna.history.experience = opts.experience(career.state.dna.history.experience);
    seed["wj.career"] = JSON.stringify(career);
  }
  if (opts.learning) {
    const career = JSON.parse(seed["wj.career"]) as { state: object };
    seed["wj.career"] = JSON.stringify({ ...career, state: { ...career.state, ...opts.learning } });
  }
  if (opts.applyUrls) {
    const jobs = JSON.parse(seed["wj.jobs"]) as { state: { jobs: Record<string, { applyUrl: string; companyDomain?: string; lake?: unknown }> } };
    for (const [id, url] of Object.entries(opts.applyUrls)) jobs.state.jobs[id] = { ...jobs.state.jobs[id], applyUrl: url, companyDomain: undefined, lake: undefined };
    seed["wj.jobs"] = JSON.stringify(jobs);
  }
  await page.addInitScript(
    ({ userId: id, seed: s }) => {
      document.cookie = `wj_user=${id}; Path=/; SameSite=Lax`;
      // The account's email, as sign-in would give it (read only under WJ_E2E_LEGACY_EMAIL=1, wj-e2e-*@example.com only).
      document.cookie = `wj_e2e_email=${encodeURIComponent(`wj-e2e-${id}@example.com`)}; Path=/; SameSite=Lax`;
      // Only the first page of the context: later navigations keep whatever the app has saved since.
      if (sessionStorage.getItem("wj-e2e-seeded")) return;
      sessionStorage.setItem("wj-e2e-seeded", "1");
      for (const [name, doc] of Object.entries(s)) localStorage.setItem(`${id}:${name}`, doc);
    },
    { userId, seed },
  );
  if (opts.latencyMs) {
    await page.route("**/api/jobs-lake/v1/search/stream", async (route) => {
      await new Promise((r) => setTimeout(r, opts.latencyMs));
      await route.continue();
    });
  }
  // Which account this is, named here rather than by the first answer from the server: the browser helper asks for its
  // token as it starts, and whichever cookie came last won, so the notice could be accepted for one account and the
  // page opened as another. Named again below, in case the helper's answer was still on its way.
  const jar = page.context();
  const { origin } = new URL(opts.baseURL ?? test.info().project.use.baseURL!);
  const id = (await jar.cookies(origin)).find((c) => c.name === "wj_uid")?.value ?? `u_${randomBytes(16).toString("hex")}`;
  const name = () => jar.addCookies([{ name: "wj_uid", value: id, url: origin, httpOnly: true, secure: true, sameSite: "Lax" }]);
  await name();
  // The privacy notice is answered the way the in-app gate would, so it doesn't interrupt the journey.
  const consent = await page.request.post("/api/privacy/consent", { data: { noticeVersion: PRIVACY_NOTICE_VERSION, accept: true, age: "adult" } });
  if (!consent.ok()) throw new Error(`Accepting the privacy notice failed: ${consent.status()}`);
  await page.request.post("/api/billing/test-plan", { data: { plan: opts.plan ?? "max" } });
  await name();
  await page.goto(next);
  if (new URL(page.url()).pathname === "/sign-in") {
    throw new Error("The web server has Supabase Auth configured, so signing in by cookie doesn't apply. Run it with NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= SUPABASE_SERVICE_ROLE_KEY= (CI's local part has none; a local .env.local does).");
  }
  if (opts.automation) {
    // Written the way the app's own store saves it ({ state, version }), once the browser carries the account's cookie.
    const doc = { state: { policy: { ...defaultPolicy(), ...opts.automation }, defaultLevel: "guided", applyMethod: "helper" }, version: POLICY_VERSION };
    const res = await page.request.put("/api/state/wj.automation", { data: { state: doc } });
    if (!res.ok()) throw new Error(`Saving the sample candidate's automation choices failed: ${res.status()}`);
    await page.reload();
  }
  return { userId };
}
