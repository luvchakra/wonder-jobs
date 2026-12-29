import { expect, test, type Page } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/**
 * The slim rows of related jobs and courses (WJ-1799): under some of Skill Up's subjects, under some communities, and
 * further down Find's results. They show real listings, stay few, and ask the server once.
 */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL && process.env.E2E_LEGACY_EMAIL !== "1", "Uses the sample candidate and listings, which only a local server has.");
test.describe.configure({ mode: "serial" });

const rows = (page: Page, name: string) => page.getByRole("group", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("wj.look.preview", "3"));
});

test("RELATED-001 Skill Up shows jobs under a few subjects, each one tap away, and doesn't ask again", async ({ page }) => {
  let asked = 0;
  page.on("request", (r) => void (r.url().includes("/api/skill-up/related/jobs") && asked++));
  await openApp(page, "/app/jobs");
  // The rows are made of listings already found, never of a search of their own.
  for (const query of ["product designer", "product manager"]) expect((await page.request.post("/api/find/jobs", { data: { query, places: [] } })).ok()).toBe(true);
  await page.goto("/app/skill-up");
  const jobs = rows(page, "Related jobs");
  await expect(jobs.first()).toBeVisible();
  const n = await jobs.count();
  expect(n).toBeLessThanOrEqual(5);
  const more = await jobs.getByRole("link", { name: /^More jobs/ }).evaluateAll((l) => l.map((a) => a.getAttribute("href")));
  expect(new Set(more).size).toBe(n);
  // Slim, inside the page, and easy to tap.
  for (const row of await jobs.all()) expect((await row.boundingBox())!.height).toBeLessThanOrEqual(80);
  for (const link of await jobs.first().getByRole("link").all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  const job = jobs.first().getByRole("link").first();
  const title = (await job.locator("span > span").first().textContent())!;
  await job.click();
  await expect(page).toHaveURL(/\/app\/jobs\/[\w.:-]+$/);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  await page.goto("/app/skill-up");
  await expect(jobs.first()).toBeVisible();
  expect(asked).toBe(1);
});

test("RELATED-002 a member's only community has one row on its subject, between it and Discover", async ({ page }) => {
  await openApp(page, "/app/network/communities");
  const made = await page.request.post("/api/network/communities", { data: { name: "Identity & Access Leaders", about: "", confirmed: true } });
  expect(made.ok()).toBe(true);
  const { community } = (await made.json()) as { community: { id: string } };
  try {
    await page.reload();
    // The sample listings hold no identity jobs, so the row is WonderWorks' own courses alone.
    const row = page.getByRole("group", { name: /^Related / });
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("link", { name: /IAM Season 1/ })).toBeVisible();
    const below = (await row.boundingBox())!.y - (await page.getByRole("link", { name: /Identity & Access Leaders/ }).boundingBox())!.y;
    expect(below).toBeGreaterThan(0);
    expect((await row.boundingBox())!.y).toBeLessThan((await page.getByRole("heading", { name: "Discover" }).boundingBox())!.y);
  } finally {
    await page.request.delete(`/api/network/communities/${community.id}`);
  }
});

test("RELATED-003 a long list on Find has a second row further down, with other courses", async ({ page }) => {
  await openApp(page, "/app/jobs?search=product%20manager&mode=full_time");
  const list = page.getByRole("list", { name: "Job results" });
  const items = list.locator(":scope > li");
  await expect(items.nth(12)).toBeVisible({ timeout: 30_000 });
  const first = rows(page, "Learn and connect");
  const next = rows(page, "More courses");
  await expect(next.first()).toBeVisible();
  expect(await next.count()).toBeLessThanOrEqual(2);
  const at = await items.evaluateAll((l) => l.flatMap((li, i) => (li.querySelector("[role=group][aria-label='Learn and connect'], [role=group][aria-label='More courses']") ? [i] : [])));
  expect(at[0]).toBe(3);
  expect(at[1]).toBe(11);
  const links = async (g: typeof first) => g.getByRole("link").evaluateAll((l) => l.map((a) => a.getAttribute("href")!).filter((h) => h.includes("/courses/")));
  const shown = await links(first);
  for (const href of await links(next.first())) expect(shown).not.toContain(href);
});
