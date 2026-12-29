import { readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { supabaseConfigured } from "./fixtures/auth";
import { openApp, SAMPLE } from "./fixtures/sample";

/**
 * Opens every page of the app and checks what must hold on all of them: it answers, nothing throws, no request of ours
 * fails with a server error, there's a level-1 heading, nothing runs off the side of the screen, and no "undefined" or
 * "NaN" is shown. The list comes from src/app itself, so a new page is covered the day it's added; a new page with a
 * [parameter] has to be given an example below, or "every page has an example" fails.
 *
 * Runs in the nightly's local part (memory only, the admin open without sign-in).
 */

const MODULES = ["internships", "teaching", "cofounders", "services", "therapists", "events", "marketplace", "scholarships"];
const COURSE = "iam-season-1";

/** What each page with a parameter is opened with. An address that doesn't exist checks the page's own "not found". */
const EXAMPLES: Record<string, string[]> = {
  "/app/applications/[id]": ["/app/applications/nope"],
  "/app/applications/[id]/interview": ["/app/applications/nope/interview"],
  "/app/applications/[id]/interview/cards": ["/app/applications/nope/interview/cards"],
  "/app/applications/[id]/interview/mock": ["/app/applications/nope/interview/mock"],
  "/app/applications/[id]/interview/test": ["/app/applications/nope/interview/test"],
  "/app/applications/[id]/prepare": ["/app/applications/nope/prepare"],
  "/app/automation/scheduled/[id]": ["/app/automation/scheduled/nope"],
  "/app/jobs/[id]": [`/app/jobs/${SAMPLE.savedJobIds[0]}`, "/app/jobs/nope"],
  "/app/jobs/[id]/apply": [`/app/jobs/${SAMPLE.savedJobIds[0]}/apply`],
  "/app/m/[module]": [...MODULES.map((m) => `/app/m/${m}`), "/app/m/nope"],
  "/app/m/[module]/company": MODULES.map((m) => `/app/m/${m}/company`),
  "/app/m/[module]/listing/[id]": MODULES.map((m) => `/app/m/${m}/listing/nope`),
  "/app/m/[module]/pipeline": MODULES.map((m) => `/app/m/${m}/pipeline`),
  "/app/m/[module]/pipeline/[id]": MODULES.map((m) => `/app/m/${m}/pipeline/nope`),
  "/app/m/[module]/saved": MODULES.map((m) => `/app/m/${m}/saved`),
  "/app/m/[module]/you": MODULES.map((m) => `/app/m/${m}/you`),
  "/app/m/[module]/you/profile": MODULES.map((m) => `/app/m/${m}/you/profile`),
  "/app/network/[id]": ["/app/network/nope"],
  "/app/network/communities/[id]": ["/app/network/communities/nope"],
  "/app/network/communities/[id]/[thread]": ["/app/network/communities/nope/nope"],
  "/app/network/listing/[module]/[id]": ["/app/network/listing/events/nope"],
  "/app/network/messages/[id]": ["/app/network/messages/nope"],
  "/app/runs/[id]": ["/app/runs/nope"],
  "/app/skill-up/courses/[slug]": [`/app/skill-up/courses/${COURSE}`, "/app/skill-up/courses/nope"],
  "/app/skill-up/courses/[slug]/assignment/[module]": [`/app/skill-up/courses/${COURSE}/assignment/nope`],
  "/app/skill-up/courses/[slug]/test/[test]": [`/app/skill-up/courses/${COURSE}/test/nope`],
  "/c/[id]": ["/c/nope"],
  "/careers/[slug]": ["/careers/nope"],
  "/careers/[slug]/[job]": ["/careers/nope/nope"],
  "/careers/[slug]/status": ["/careers/nope/status"],
  "/courses/[slug]": [`/courses/${COURSE}`, "/courses/nope"],
  "/certificate/[code]": ["/certificate/nope"],
  "/find/[module]": MODULES.map((m) => `/find/${m}`),
  "/j/[id]": ["/j/nope"],
  "/p/[slug]": ["/p/nope"],
  "/platform/jobs-lake/learning-analytics/[slug]": [`/platform/jobs-lake/learning-analytics/${COURSE}`, "/platform/jobs-lake/learning-analytics/nope"],
  "/platform/jobs-lake/sources/[id]": ["/platform/jobs-lake/sources/greenhouse", "/platform/jobs-lake/sources/nope"],
  "/receipt/[order]": ["/receipt/nope"],
  "/s/[module]/[id]": ["/s/events/nope"],
};

function routes(dir = join(__dirname, "../src/app"), at = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return routes(join(dir, e.name), e.name.startsWith("(") ? at : `${at}/${e.name}`);
    return e.name === "page.tsx" ? [at || "/"] : [];
  });
}

const ALL = routes().sort();
const PATHS = ALL.flatMap((r) => (r.includes("[") ? (EXAMPLES[r] ?? []) : [r]));
/** The three looks and both sizes, without opening every page six times: the first and third look on desktop, the first and second on a phone. */
const LOOKS: Record<string, string[]> = { chromium: ["1", "3"], "Mobile Chrome": ["1", "2"] };
const PER_TEST = 12;

async function look(page: Page, path: string): Promise<string[]> {
  const faults: string[] = [];
  const onError = (e: Error) => faults.push(`threw ${e.message.slice(0, 200)}`);
  const onResponse = (r: { status(): number; url(): string }) => {
    const u = new URL(r.url());
    if (r.status() >= 500 && u.host === new URL(page.url()).host) faults.push(`${r.status()} from ${u.pathname}`);
  };
  page.on("pageerror", onError);
  page.on("response", onResponse);
  const res = await page.goto(path, { waitUntil: "load" });
  if ((res?.status() ?? 0) >= 500) faults.push(`answered ${res?.status()}`);
  // Some headings come with the page's data, so they get a moment; the rest is read once the page has settled.
  await page.locator("h1").first().waitFor({ state: "attached", timeout: 8_000 }).catch(() => faults.push("has no level-1 heading"));
  await page.waitForTimeout(300);
  const seen = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    odd: document.body.innerText.match(/.{0,30}(\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|Application error).{0,30}/)?.[0],
  }));
  if (seen.over > 1) faults.push(`runs ${seen.over}px off the screen`);
  if (seen.odd) faults.push(`shows "${seen.odd}"`);
  page.off("pageerror", onError);
  page.off("response", onResponse);
  return faults.map((f) => `${path} ${f}`);
}

test.describe("Every page opens", () => {
  test.beforeEach(({}, info) => {
    info.skip(!(info.project.name in LOOKS), "Chromium desktop and phone cover the layouts");
    info.skip(supabaseConfigured() || !!process.env.PLAYWRIGHT_BASE_URL, "Local part only: the admin opens there without sign-in");
  });

  test("PAGES-000 every page with a parameter has an example", () => {
    expect(ALL.filter((r) => r.includes("[") && !EXAMPLES[r]?.length)).toEqual([]);
    expect(Object.keys(EXAMPLES).filter((r) => !ALL.includes(r))).toEqual([]);
  });

  for (const ui of ["1", "2", "3"]) {
    for (let i = 0; i < PATHS.length; i += PER_TEST) {
      const paths = PATHS.slice(i, i + PER_TEST);
      test(`PAGES look ${ui}, ${paths[0]} to ${paths[paths.length - 1]}`, async ({ page }, info) => {
        info.skip(!LOOKS[info.project.name]?.includes(ui), "This look is opened at the other size");
        await page.addInitScript((u) => localStorage.setItem("wj.look.preview", u), ui);
        await openApp(page, "/app/jobs");
        const faults: string[] = [];
        for (const path of paths) faults.push(...(await look(page, path)));
        expect(faults).toEqual([]);
      });
    }
  }
});
