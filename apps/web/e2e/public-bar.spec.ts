import { expect, test, type Page } from "@playwright/test";

/**
 * The top bar of the pages that work without an account, at every phone width (WJ-1812). A phone drew "Sign in"
 * over the end of the name: a page 388 wide, where the logo and the two buttons needed 412.
 */
const BARS = ["/s/skillup/ai-for-hr--1-2", "/find", "/courses", "/", "/careers"];
// 194 is that phone with the page zoomed to 200%.
const WIDTHS = [194, 320, 360, 388, 412, 480, 768];

/** What runs into something else in the bar, or past the screen. */
const clashes = (page: Page) =>
  page.locator("header").first().evaluate((bar) => {
    const things = [...bar.querySelectorAll("img, a, button")].filter((e) => !e.querySelector("img")).map((e) => ({ name: e.getAttribute("alt") || e.getAttribute("aria-label") || e.textContent!.trim(), box: e.getBoundingClientRect() })).filter((t) => t.box.width > 0);
    const off = things.filter((t) => t.box.left < -0.5 || t.box.right > window.innerWidth + 0.5).map((t) => `${t.name} is off the screen`);
    const over = things.flatMap((a, i) => things.slice(i + 1).filter((b) => Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 0.5 && Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 0.5).map((b) => `${a.name} runs into ${b.name}`));
    return [...off, ...over];
  });

test.describe("the public pages' top bar", () => {
  test.beforeEach(({}, info) => info.skip(info.project.name !== "chromium", "It sets its own widths"));

  for (const path of BARS) {
    test(`SHARED-006 nothing overlaps on ${path}, on any phone or with large text`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("header").first()).toBeVisible();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(() => clashes(page), { message: `${width} wide` }).toEqual([]);
      }
      // The phone's own text size at 200%: the words grow, the page's width doesn't.
      await page.locator("header").first().evaluate((bar) => {
        const all = [...bar.querySelectorAll<HTMLElement>("*")].map((e) => [e, parseFloat(getComputedStyle(e).fontSize)] as const);
        for (const [e, size] of all) e.style.fontSize = `${size * 2}px`;
      });
      for (const width of [320, 388]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(() => clashes(page), { message: `${width} wide, text at 200%` }).toEqual([]);
      }
    });
  }

  test("SHARED-007 both ways in stay on a narrow phone, and lead back to the video", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(BARS[0]!);
    const bar = page.locator("header").first();
    await expect(bar.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await bar.getByRole("button", { name: "Sign up", exact: true }).click();
    await page.waitForURL(/\/sign-up\?/);
    expect(new URL(page.url()).searchParams.get("next")).toContain("ai-for-hr");
  });
});
