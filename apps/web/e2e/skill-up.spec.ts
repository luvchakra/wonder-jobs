import { expect, test, type Locator } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** Skill Up's page on a phone is compact (WJ-1793), and stays easy to tap. */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");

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
