import { expect, test as base, type Locator, type Page, type TestInfo } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** Skill Up's page on a phone is compact (WJ-1793), and stays easy to tap. */
base.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");

const test = (name: string, run: (a: { page: Page }) => Promise<void>) =>
  base(`trial ${name}`, async ({ page }, info: TestInfo) => {
    base.skip(info.project.name !== "chromium");
    await run({ page }).then(
      () => console.log(`\n::notice title=ok ${name.slice(0, 60)}::passed`),
      (e: Error) => console.log(`\n::notice title=bad ${name.slice(-20)}::${JSON.stringify(e.message.replace(/\u001b\[\d+m/g, "")).slice(0, 3000)}`),
    );
  });
const learning = {
  courseLessonsWatched: ["cloud-security-foundations/1.1", "iam-season-1/1.1", "ai-governance-foundations/1.1"],
  courseLastLessons: {
    "cloud-security-foundations": { lesson: "1.2", at: "2026-12-29T09:00:00.000Z" },
    "iam-season-1": { lesson: "1.2", at: "2026-12-29T08:00:00.000Z" },
    "ai-governance-foundations": { lesson: "1.2", at: "2026-12-29T07:00:00.000Z" },
  },
};

for (const ui of [1, 3])
  test(`SKILL-UP-001 on a phone every course being taken is on the first screen, lined up and easy to tap (UI ${ui})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    await openApp(page, "/app/skill-up", { learning });
    const card = page.getByRole("region", { name: "Courses I'm taking" });
    await expect(card.getByRole("link")).toHaveCount(3);
    const box = async (l: Locator) => (await l.boundingBox())!;
    const middle = async (l: Locator) => box(l).then((b) => b.y + b.height / 2);

    // In the third UI the title is in the bar at the top, so its line of help stands alone beside the button.
    if (ui === 3) expect(Math.abs((await middle(page.getByRole("link", { name: "Request a course", exact: true }))) - (await middle(page.getByText("Free courses, in short lessons."))))).toBeLessThanOrEqual(2);
    const bottom = await box(page.locator("[data-bottom-bar]").filter({ visible: true }));
    const taking = await box(card);
    expect(taking.y + taking.height).toBeLessThanOrEqual(bottom.y);
    for (const c of await page.locator("main").locator("a, button, select").filter({ visible: true }).all()) expect((await box(c)).height, (await c.textContent()) ?? "").toBeGreaterThanOrEqual(36);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

/** How a piece of text is set: everything a reader could see differ. */
const look = (l: Locator) =>
  l.first().evaluate((e) => {
    const c = getComputedStyle(e);
    const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color } = c;
    return { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color };
  });

// Owner, 2026-12-29: "The fonts for the skill up page should actually match with what you have in the find page."
for (const [ui, width] of [[1, 390], [3, 390], [3, 1280]] as const)
  test(`SKILL-UP-002 its text is set as Find's is (UI ${ui}, ${width} wide)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    await openApp(page, "/app/jobs", { learning });
    const main = page.locator("main");
    const card = main.getByRole("article").first();
    await expect(card.getByRole("heading")).toBeVisible();
    const find = {
      pill: await look(main.locator("button.wj-pill:not([title=Refine])").filter({ visible: true })),
      line: await look(main.locator("p").filter({ hasText: /^Showing / })),
      title: await look(card.getByRole("heading")),
      facts: await look(card.locator("h3 + p")),
    };
    // Full-time jobs have a line to press where every other kind of Find has the search box.
    await page.goto("/app/m/teaching");
    const box = await look(main.locator("input[enterkeyhint=search]"));

    await page.goto("/app/skill-up");
    const taking = page.getByRole("region", { name: "Courses I'm taking" });
    await expect(taking).toBeVisible();
    const skillUp = {
      box: await look(page.getByRole("searchbox", { name: "Search courses and lessons" })),
      pill: await look(page.getByRole("button", { name: "My courses", exact: true })),
      line: await look(page.getByText("Free courses, in short lessons.")),
      title: await look(taking.getByText("Cloud Security Foundations")),
      facts: await look(taking.getByText(/^Lesson 1\.2/)),
    };
    expect(skillUp).toEqual({ box, ...find });
    // Every heading and course title down the page is set as a listing's title, and every card's words as a listing's.
    for (const h of await main.locator("h2").filter({ visible: true }).all()) expect(await look(h), (await h.textContent()) ?? "").toEqual(find.title);
    const rail = page.getByRole("region", { name: "Identity" }).getByRole("listitem").first();
    expect(await look(rail.getByText("IAM Season 1", { exact: true }))).toEqual(find.title);
  });
