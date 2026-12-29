import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** A course that is one of a series: the series' cover and a tab for each of its courses (WJ-1202). */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");
// Chromium 161 may rest a pinned bar half a pixel past the edge (0.9896 of a 48px tab), which nobody can see.
const WHOLE = 0.98;
const at = (slug: string) => `/app/skill-up/courses/${slug}`;
const tabs = (page: Page, name: string) => page.getByRole("navigation", { name: `${name} series` });

/** What this member is sent, changed first: a course left out, or one for sale. */
const listed = (page: Page, change: (courses: { slug: string }[]) => unknown[]) =>
  page.route("**/api/skill-up/courses", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { courses: change(((await response.json()) as { courses: { slug: string }[] }).courses) } });
  });

test("a tab opens the series' other course on its own page, by press or by keyboard, and Back returns", async ({ page }) => {
  await openApp(page, at("ai-governance-season-2"));
  const nav = tabs(page, "AI Governance");
  await expect(nav.getByRole("link")).toHaveText(["Basic: AI Governance Foundations", "Intermediate: AI Governance Season 2", "Advanced: AI Governance Season 3"]);
  await expect(nav.locator("[aria-current=page]")).toHaveText(/^Intermediate/);
  await expect(page.locator('img[src*="/courses/series/ai-governance"]')).toBeVisible();

  await nav.getByRole("link", { name: /^Advanced/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${at("ai-governance-season-3")}$`));
  await expect(page.getByRole("heading", { level: 1, name: "AI Governance Season 3" })).toBeVisible();
  // The keyboard's place stays on the tabs.
  await expect(nav.locator("[aria-current=page]")).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "AI Governance Season 2" })).toBeVisible();
});

test("beside lessons to read the tabs keep to the lessons, without the cover", async ({ page }) => {
  await openApp(page, `${at("quantum-computing-basics")}?learn=1`);
  const nav = tabs(page, "Quantum Computing");
  await expect(nav.getByRole("link")).toHaveCount(3);
  await expect(page.locator('img[src*="/courses/series/"]')).toHaveCount(0);
  await nav.getByRole("link", { name: /^Programming/ }).click();
  await expect(page).toHaveURL(new RegExp(`${at("quantum-programming")}\\?learn=1$`));
  await expect(page.locator("#lesson")).toBeVisible();
});

test("a course this member can't see has no tab, and one left alone has no series", async ({ page }) => {
  await listed(page, (all) => all.filter((c) => c.slug !== "iam-season-2" && c.slug !== "ai-governance-season-2" && c.slug !== "ai-governance-season-3"));
  await openApp(page, at("iam-season-1"));
  await expect(tabs(page, "Identity and Access Management").getByRole("link")).toHaveText(["Basic: IAM Season 1", "Advanced: IAM Season 3"]);
  await expect(page.getByText("IAM Season 2")).toHaveCount(0);
  await openApp(page, at("ai-governance-foundations"));
  await expect(page.getByRole("heading", { level: 1, name: "AI Governance Foundations" })).toBeVisible();
  await expect(tabs(page, "AI Governance")).toHaveCount(0);
});

test("a course for sale keeps its price and its lock under its tab", async ({ page }) => {
  await listed(page, (all) => all.map((c) => (c.slug === "cloud-security-season-3" ? { ...c, charged: true, locked: true, offer: { amount: 49900, list: 49900, currency: "INR", free: ["1.1"], canBuy: true } } : c)));
  await openApp(page, at("cloud-security-foundations"));
  await tabs(page, "Cloud Security").getByRole("link", { name: /^Advanced/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cloud Security Season 3" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Buy/ }).first()).toBeVisible();
  await expect(page.getByLabel("Opens when you buy the course").first()).toBeAttached();
});

test("on a phone the cover is a slim band, and Start course is on the first screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // A long series name, and a course title on two lines.
  for (const slug of ["iam-season-2", "python-for-data-analysis-season-2"]) {
    await openApp(page, at(slug));
    const start = await page.getByRole("button", { name: "Start course" }).boundingBox();
    const bar = await page.locator("[data-bottom-bar]").filter({ visible: true }).boundingBox();
    expect(start!.y + start!.height, slug).toBeLessThanOrEqual(bar!.y);
  }
});

for (const [width, height] of [[1280, 800], [390, 844]] as const)
  test(`the tabs stay in view while scrolling, and a tab pressed from there opens the next course at its top (${width} wide)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page, at("ai-governance-foundations"));
    const nav = tabs(page, "AI Governance");
    await expect(nav).toBeVisible();
    await page.getByRole("heading", { name: "Requirements" }).waitFor();
    await page.evaluate(() => window.scrollTo(0, 1500));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);
    const advanced = nav.getByRole("link", { name: /^Advanced/ });
    await expect(advanced).toBeInViewport({ ratio: WHOLE });
    // Nothing lies over it: a plain press reaches it.
    await advanced.click();
    const title = page.getByRole("heading", { level: 1, name: "AI Governance Season 3" });
    await expect(title).toBeInViewport({ ratio: WHOLE });
    await expect(nav).toBeInViewport({ ratio: WHOLE });
  });

for (const [width, height] of [[1280, 800], [390, 844]] as const)
  test(`beside a video the tabs are under it, and one opens the next course on its own video (${width} wide)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openApp(page, `${at("ai-governance-foundations")}?learn=1`);
    const nav = tabs(page, "AI Governance");
    const video = page.locator("#lesson");
    await expect(nav).toBeVisible();
    expect((await nav.boundingBox())!.y).toBeGreaterThan((await video.boundingBox())!.y + (await video.boundingBox())!.height);
    await page.evaluate(() => window.scrollTo(0, 300));
    await nav.getByRole("link", { name: /^Advanced/ }).click();
    await expect(page).toHaveURL(new RegExp(`${at("ai-governance-season-3")}\\?learn=1$`));
    await expect(video).toBeInViewport({ ratio: WHOLE });
    await expect(nav.locator("[aria-current=page]")).toBeFocused();
  });
