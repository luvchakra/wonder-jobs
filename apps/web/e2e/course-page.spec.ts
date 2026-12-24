import { test, expect } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** A course's page before its lessons (WJ-1250): what it says, its folding content, and into a lesson and back. */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");
const PAGE = "/app/skill-up/courses/quantum-programming";

test("the page describes the course, and a lesson opens from it and comes back", async ({ page }) => {
  await openApp(page, PAGE);
  for (const name of ["What you'll learn", "Course content", "This course includes", "Requirements", "Description", "Related courses", "Instructor", "Ratings and reviews", "Hands on"]) await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const content = page.getByRole("region", { name: "Course content" });
  await page.getByRole("button", { name: "Expand all sections" }).click();
  await expect(content.locator("ul[hidden]")).toHaveCount(0);
  await page.getByRole("button", { name: "Collapse all sections" }).click();
  await expect(content.locator("ul:not([hidden])")).toHaveCount(0);
  await expect(page.getByText("No ratings yet. You can rate the course once you finish a lesson.")).toBeVisible();
  await page.getByRole("button", { name: "Start course" }).click();
  await expect(page.locator("#lesson")).toBeVisible();
  await expect(page).toHaveURL(/learn=1/);
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Continue: lesson 1\.1$/ })).toBeVisible();
});
