import { expect, test } from "./site";

/** The pages a visitor opens first. Read only: these run against the live site too. */
for (const path of ["/", "/features", "/courses", "/careers", "/sign-in", "/sign-up", "/contact", "/privacy", "/terms"])
  test(`${path} opens, with a heading and no script error`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe(path);
    await expect(page.locator("h1").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

test("a course's page opens from the list of courses", async ({ page }) => {
  await page.goto("/courses");
  const course = page.locator('main a[href^="/courses/"]').first();
  const href = await course.getAttribute("href");
  expect((await page.goto(href!))?.status()).toBe(200);
  await expect(page.locator("h1").first()).toBeVisible();
});
