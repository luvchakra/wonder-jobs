import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./fixtures/sample";

const at = (slug: string) => `/app/skill-up/courses/${slug}`;
/** Pictures come back in the log: the report can't be downloaded from where they're looked at. */
const shot = async (page: Page, name: string, o: { clip?: number; full?: boolean; quality?: number } = {}) => {
  const v = page.viewportSize()!;
  const b = (await page.screenshot({ type: "jpeg", quality: o.quality ?? 60, fullPage: o.full, ...(o.clip ? { clip: { x: 0, y: 0, width: v.width, height: o.clip } } : {}) })).toString("base64");
  const n = Math.ceil(b.length / 16000);
  let out = "";
  for (let i = 0; i < n; i++) out += `PIC ${name} ${i} ${n} ${b.slice(i * 16000, (i + 1) * 16000)}\n`;
  process.stdout.write(out);
};
const ALL = ["iam-season-1", "identity-for-ai-agents", "ai-automation-season-2", "ai-governance-foundations", "prompt-writing-for-work", "ai-app-security-season-2", "cloud-security-season-3", "security-operations-basics", "dpdp-for-it-teams", "application-security-season-3", "sql-for-data-analysis-season-1", "python-for-data-analysis-season-2", "spreadsheet-skills", "quantum-programming"];
test.describe.configure({ mode: "default" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium"));
for (const [w, h] of [[360, 740], [390, 844], [820, 1180], [1024, 768], [1440, 900]] as const)
  test(`all at ${w}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: w, height: h });
    await openApp(page, at(ALL[0]));
    for (const s of w === 390 || w === 1440 ? ALL : ["application-security-season-3"]) {
      await page.goto(at(s));
      await expect(page.locator('img[src*="/courses/series/"]')).toBeVisible();
      await page.waitForTimeout(500);
      const m = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label$=" series"] ul')!;
        return { over: document.documentElement.scrollWidth - innerWidth, tabs: nav.scrollWidth - nav.clientWidth, tabH: nav.querySelector("a")!.getBoundingClientRect().height, start: Math.round([...document.querySelectorAll("button")].find((b) => /^Start course|^Continue/.test(b.textContent ?? "") && b.getBoundingClientRect().height > 0)?.getBoundingClientRect().bottom ?? -1) };
      });
      console.log(`MEASURE ${w} ${s} ${JSON.stringify(m)}`);
      await shot(page, `${w}-${s}`, s === "ai-governance-foundations" || w === 360 || w === 820 || w === 1024 ? {} : { clip: w === 390 ? 560 : 520 });
    }
  });
for (const ui of ["2", "3"])
  test(`look ${ui}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), ui);
    for (const [w, h] of [[390, 844], [1440, 900]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await openApp(page, at("ai-governance-season-2"));
      await page.waitForTimeout(800);
      await shot(page, `ui${ui}-${w}`);
    }
  });
test("lessons, switching, long page", async ({ page }) => {
  test.setTimeout(180_000);
  for (const [w, h] of [[390, 844], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page, `${at("quantum-computing-basics")}?learn=1`);
    await page.waitForTimeout(800);
    await shot(page, `learn-${w}`);
    await page.goto(at("ai-governance-foundations"));
    const nav = page.getByRole("navigation", { name: "AI Governance series" });
    await nav.waitFor();
    // Every frame while the tab changes: where the tabs are, and whether the page ever goes blank.
    await page.evaluate(() => {
      const w = window as unknown as { seen: string[]; on: boolean };
      w.seen = []; w.on = true;
      const f = () => { const n = document.querySelector('nav[aria-label$=" series"]'); const s = `${n ? Math.round(n.getBoundingClientRect().top) : "none"}/${scrollY}`; if (w.seen.at(-1) !== s) w.seen.push(s); if (w.on) requestAnimationFrame(f); };
      f();
    });
    await nav.getByRole("link", { name: /^Advanced/ }).click();
    await page.getByRole("heading", { level: 1, name: "AI Governance Season 3" }).waitFor();
    await page.waitForTimeout(700);
    console.log(`MEASURE switch ${w} ${JSON.stringify(await page.evaluate(() => (window as unknown as { seen: string[] }).seen))} focus=${await page.evaluate(() => document.activeElement?.textContent)}`);
    await shot(page, `after-switch-${w}`);
    if (w === 1440) await shot(page, `full-${w}`, { full: true, quality: 45 });
    // A series with no picture yet.
    await page.route("**/api/skill-up/courses", async (route) => {
      const r = await route.fetch(); const j = await r.json();
      const i = j.courses.find((c: { slug: string }) => c.slug === "investing-basics");
      await route.fulfill({ response: r, json: { courses: [...j.courses, { ...i, slug: "investing-season-2", title: "Investing Season 2", level: "intermediate" }] } });
    });
    await page.goto(at("investing-basics"));
    await page.waitForTimeout(1200);
    await shot(page, `nocover-${w}`);
    await page.unroute("**/api/skill-up/courses");
    await page.goto("/app/skill-up");
    await page.waitForTimeout(1200);
    await shot(page, `catalogue-${w}`);
  }
});
