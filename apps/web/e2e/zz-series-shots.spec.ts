import { test, type Page } from "@playwright/test";
import { openApp } from "./fixtures/sample";
import { COURSES } from "../src/server/skillup/courses";
import { seriesOf } from "../src/domain/skills/courseSeries";

const at = (slug: string) => `/app/skill-up/courses/${slug}`;
const shot = async (page: Page, name: string, clip?: number) => {
  const v = page.viewportSize()!;
  const b = (await page.screenshot({ type: "jpeg", quality: 85, ...(clip ? { clip: { x: 0, y: 0, width: v.width, height: clip } } : {}) })).toString("base64");
  const n = Math.ceil(b.length / 16000);
  let out = "";
  for (let i = 0; i < n; i++) out += `PIC ${name} ${i} ${n} ${b.slice(i * 16000, (i + 1) * 16000)}\n`;
  process.stdout.write(out);
};
test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium"));
/** The least screen height that shows Start course whole above the bottom bar. */
const need = (page: Page) =>
  page.evaluate(() => {
    const seen = (e: Element) => e.getBoundingClientRect().height > 0;
    const b = [...document.querySelectorAll("button")].find((x) => /^(Start course|Continue)/.test(x.textContent ?? "") && seen(x))!.getBoundingClientRect().bottom;
    const bar = [...document.querySelectorAll("[data-bottom-bar]")].find(seen)!.getBoundingClientRect().top;
    const p = [...document.querySelectorAll("p")].find((x) => /courses · /.test(x.textContent ?? ""))!;
    const box = p.parentElement!;
    return { need: Math.ceil(b + innerHeight - bar), spill: box.scrollHeight - box.clientHeight, tabs: (() => { const u = document.querySelector('nav[aria-label$=" series"] ul')!; return u.scrollWidth - u.clientWidth; })() };
  });
const inSeries = COURSES.filter((c) => seriesOf(c, COURSES).length).map((c) => c.slug);
for (const part of [0, 1])
  test(`need ${part}`, async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, at(inSeries[0]));
    for (const slug of inSeries.filter((_, i) => i % 2 === part)) {
      await page.goto(at(slug));
      await page.getByRole("button", { name: "Start course" }).waitFor();
      const out: Record<string, unknown> = {};
      for (const w of [320, 360, 375, 390, 412, 430]) {
        await page.setViewportSize({ width: w, height: 844 });
        await page.waitForTimeout(60);
        out[w] = Object.values(await need(page)).join("/");
      }
      console.log(`MEASURE ${slug} ${JSON.stringify(out)}`);
      await page.setViewportSize({ width: 390, height: 844 });
    }
  });
test("pictures", async ({ page }) => {
  test.setTimeout(240_000);
  const go = async (w: number, h: number, slug: string, name: string, clip?: number) => {
    await page.setViewportSize({ width: w, height: h });
    await openApp(page, at(slug));
    await page.getByRole("button", { name: "Start course" }).waitFor();
    await page.waitForTimeout(500);
    await shot(page, name, clip);
  };
  await go(390, 844, "iam-season-2", "p390-iam");
  await go(390, 844, "python-for-data-analysis-season-2", "p390-python");
  await go(360, 740, "ai-governance-foundations", "p360-gov");
  await go(375, 667, "ai-app-security-season-2", "p375-app");
  await go(320, 640, "iam-season-1", "p320-iam", 400);
  await go(430, 932, "cloud-security-foundations", "p430-cloud", 400);
  await go(700, 900, "iam-season-1", "t700", 500);
  await go(820, 1180, "iam-season-1", "t820", 500);
  await go(1440, 900, "iam-season-1", "d1440", 500);
  for (const ui of ["2", "3"]) {
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), ui);
    await go(390, 844, "ai-governance-foundations", `ui${ui}`);
    console.log(`MEASURE ui${ui} ${JSON.stringify(await need(page))}`);
  }
});
