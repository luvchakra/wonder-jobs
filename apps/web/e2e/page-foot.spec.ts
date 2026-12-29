import { expect, test, type Page } from "@playwright/test";
import { UI_PREVIEW_KEY } from "../src/domain/platform/ui";
import type { TeachingListing } from "../src/modules/teaching/domain";
import type { FindRun } from "../src/wonderworks/find/ModuleFind";
import { openApp } from "./fixtures/sample";

/**
 * FOOT: the end of a page on a phone (owner, 2026-12-29: "Remove all the extra empty blank spaces at the bottom
 * vertically"). With the bottom bar slid away only a small gap is left under the last line, and nothing stays covered.
 */
const LISTINGS: TeachingListing[] = Array.from({ length: 14 }, (_, i) => ({
  id: `opp_foot_${i}`,
  origin: "outside",
  title: `Quantum physics lecturer ${i + 1}`,
  company: "Sample College",
  location: "Pune",
  terms: { subject: "Physics", currency: "INR" },
  termsFrom: "posting",
  description: "Teach quantum physics.",
  applyUrl: "https://example.com/apply",
  postedAt: new Date().toISOString(),
  sourceId: "sample",
  sourceName: "Sample source",
}));
const RUN: FindRun<TeachingListing> = {
  results: LISTINGS,
  sources: [{ id: "sample", name: "Sample source", state: "ok", count: LISTINGS.length }],
  searched: { query: "quantum", places: [] },
};

async function openFind(page: Page) {
  await page.route("**/api/m/teaching/search", (r) => r.fulfill({ json: RUN }));
  await openApp(page, "/app/m/teaching");
  await page.locator("#main").getByRole("textbox", { name: /^Search / }).fill("quantum");
  await page.locator("#main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator("#main").getByText(/^Searched \d+ of \d+ source/)).toBeVisible();
}

/** Down by the wheel, as a reader goes, until the page goes no further and its bars have settled. */
async function toEnd(page: Page) {
  await page.mouse.move(195, 400);
  const left = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight - window.scrollY);
  for (let i = 0; i < 60; i++) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(60);
    if ((await left()) <= 1) break;
  }
  // The bars settle 180ms after the last scroll, and take 200ms over it.
  await page.waitForTimeout(700);
  expect(await left()).toBeLessThanOrEqual(1);
}

/** What the foot of the screen holds: the last thing drawn in the page, the bar, and the round arrow. */
const foot = (page: Page) =>
  page.evaluate(() => {
    const drawn = [...document.querySelectorAll("#main *")].filter((e) => {
      if (e.closest(".sr-only, .wj-sr-only, [aria-hidden=true], dialog:not([open])") || !e.getClientRects().length) return false;
      if (e.matches("svg, img, input, textarea, video, button, a")) return true;
      return [...e.childNodes].some((n) => n.nodeType === 3 && !!n.textContent!.trim());
    });
    const last = Math.max(...drawn.map((e) => e.getBoundingClientRect().bottom));
    const bar = [...document.querySelectorAll("[data-bottom-bar]")].find((e) => e.getClientRects().length);
    const arrow = [...document.querySelectorAll('button[aria-label="Back to top"]')].find((e) => !e.closest("#main"));
    return {
      gap: Math.round(window.innerHeight - last),
      barTop: bar ? Math.round(window.innerHeight - bar.getBoundingClientRect().top) : 0,
      arrow: arrow ? Number(getComputedStyle(arrow).opacity) : 0,
      extent: document.documentElement.scrollHeight - window.innerHeight,
    };
  });

for (const look of ["2", "3"] as const) {
  test.describe(`look ${look}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [UI_PREVIEW_KEY, look]);
    });

    test("FOOT-001 Find's results end soon after their last line", async ({ page }) => {
      await openFind(page);
      await toEnd(page);
      const end = await foot(page);
      expect(end.barTop).toBeLessThanOrEqual(0);
      expect(end.arrow).toBe(0);
      expect(end.gap).toBeGreaterThanOrEqual(8);
      expect(end.gap).toBeLessThanOrEqual(32);
      // Back up: the bar and the round arrow return, and the page keeps its place.
      await page.mouse.wheel(0, -260);
      await page.waitForTimeout(700);
      const up = await foot(page);
      expect(up.barTop).toBeGreaterThan(40);
      expect(up.arrow).toBe(1);
      expect(Math.abs(up.gap - (end.gap - 260))).toBeLessThanOrEqual(1);
      // And down again to the same end.
      await toEnd(page);
      expect((await foot(page)).gap).toBe(end.gap);
      // The way up at the very end: the page's own button, and the round arrow by the keyboard.
      await expect(page.locator('button[aria-label="Back to top"]')).not.toHaveAttribute("inert");
      const top = page.locator("#main").getByRole("button", { name: "Back to top" });
      await top.click();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(1);
    });

    test("FOOT-002 a page only a little longer than the screen keeps its last line above the bar", async ({ page }) => {
      await openFind(page);
      for (const more of [30, 90, 125, 170]) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForTimeout(500);
        const { extent } = await foot(page);
        await page.setViewportSize({ width: 390, height: 844 + extent - more });
        await page.waitForTimeout(300);
        await page.mouse.move(195, 400);
        // A little at a time, then all at once.
        for (const step of [40, 400]) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.waitForTimeout(500);
          for (let i = 0; i < 400 / step; i++) {
            await page.mouse.wheel(0, step);
            await page.waitForTimeout(260);
          }
          await page.waitForTimeout(500);
          const at = await foot(page);
          expect(at.gap, `${more}px to scroll, ${step} at a time`).toBeGreaterThanOrEqual(Math.max(8, at.barTop));
        }
      }
    });
  });
}
