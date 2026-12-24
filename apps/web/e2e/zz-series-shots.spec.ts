import { test, type Page } from "@playwright/test";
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
test.describe.configure({ mode: "default" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium"));
for (const [w, h] of [[360, 740], [390, 844], [1440, 900]] as const)
  test(`final ${w}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    for (const p of ["ai-governance-foundations", "iam-season-2", "ai-app-security-season-2", "quantum-computing-basics?learn=1"]) {
      await openApp(page, at(p));
      await page.waitForTimeout(700);
      const m = await page.evaluate(() => { const n = document.querySelector('nav[aria-label$=" series"] ul')!; return [n.scrollWidth - n.clientWidth, document.documentElement.scrollWidth - innerWidth]; });
      console.log(`MEASURE ${w} ${p} ${m}`);
      await shot(page, `${w}-${p.replace("?learn=1", "-lessons")}`, { quality: 85 });
    }
  });
