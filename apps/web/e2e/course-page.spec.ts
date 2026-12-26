import { test, expect } from "@playwright/test";
import { RULES_DEFAULT } from "../src/domain/skills/study";
import { openApp } from "./fixtures/sample";

/** A course's page before its lessons (WJ-1250): what it says, its folding content, and into a lesson and back. */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");
const PAGE = "/app/skill-up/courses/quantum-programming";

test("the page describes the course, and a lesson opens from it and comes back", async ({ page }) => {
  await openApp(page, PAGE);
  for (const name of ["What you'll learn", "Course content", "This course includes", "Requirements", "Description", "Related courses", "Instructor"]) await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  const content = page.getByRole("region", { name: "Course content" });
  await page.getByRole("button", { name: "Expand all sections" }).click();
  await expect(content.locator("ul[hidden]")).toHaveCount(0);
  await page.getByRole("button", { name: "Collapse all sections" }).click();
  await expect(content.locator("ul:not([hidden])")).toHaveCount(0);
  // Nobody has rated it, and this member hasn't finished a lesson: no empty section.
  await expect(page.getByRole("heading", { name: "Ratings and reviews" })).toHaveCount(0);
  await page.getByRole("button", { name: "Start course" }).click();
  await expect(page.locator("#lesson")).toBeVisible();
  await expect(page).toHaveURL(/learn=1/);
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Continue: lesson 1\.1$/ })).toBeVisible();
});

test("the reviews show once there is one to read or this member may write one, and a failed load says so", async ({ page }) => {
  const none = { learners: null, count: 0, average: null, spread: [0, 0, 0, 0, 0], reviews: [], mine: null, mayReview: true, name: "Test P." };
  await page.route("**/api/skill-up/reviews?**", (r) => r.fulfill({ json: none }));
  await page.route("**/api/skill-up/study?**", (r) => r.fulfill({ status: 503, json: { error: "The quizzes couldn't be opened just now." } }));
  await openApp(page, PAGE);
  await expect(page.getByRole("button", { name: "Rate this course" })).toBeVisible();
  await expect(page.getByText("The quizzes couldn't be opened just now.")).toBeVisible();
  await page.unroute("**/api/skill-up/reviews?**");
  await page.route("**/api/skill-up/reviews?**", (r) => r.fulfill({ json: { ...none, mayReview: false, count: 1, average: 4, spread: [0, 1, 0, 0, 0], reviews: [{ id: "cr_aaaaaa1", stars: 4, text: "Clear lessons.", name: "Test A.", at: "2026-12-20T00:00:00Z" }] } }));
  await openApp(page, PAGE);
  await expect(page.getByText("Clear lessons.")).toBeVisible();
  await page.unroute("**/api/skill-up/reviews?**");
  await page.route("**/api/skill-up/reviews?**", (r) => r.fulfill({ status: 500, json: {} }));
  await openApp(page, PAGE);
  await expect(page.getByText("The reviews couldn't be loaded just now.")).toBeVisible();
});

test("the flashcards are on the page, every key term as a card, and aren't a download", async ({ page }) => {
  const terms = [["Qubit", "The unit of quantum information."], ["Gate", "A step that changes qubits."], ["Shot", "One run of a circuit."]];
  const file = (name: string, title: string) => ({ name, title, about: "For later", bytes: 900_000 });
  const study = { quizzes: [], assessmentQuestions: 0, assignments: [], results: {}, exam: { open: false, triesLeft: 0, nextAt: null }, running: [], certificate: null, rules: RULES_DEFAULT, terms, sheet: [{ title: "In short", lines: ["One line."] }], files: [file("workbook.pdf", "Workbook"), file("all-resources.zip", "Everything")] };
  await page.route("**/api/skill-up/study?**", (r) => r.fulfill({ json: { study } }));
  for (const lessons of ["", "?learn=1"]) {
    await openApp(page, `${PAGE}${lessons}`);
    await page.getByRole("tab", { name: "Flashcards" }).click();
    const aids = page.locator("section[aria-labelledby=learn]");
    for (const [term, meaning] of terms) {
      await aids.getByRole("button", { name: `${term} Tap for the meaning` }).click();
      await expect(aids.getByRole("button", { name: `${meaning} Tap for the term` })).toBeVisible();
      await aids.getByRole("button", { name: "Next card" }).click();
    }
    await expect(aids).toContainText("1 of 3");
    await expect(page.locator("#resources")).toContainText("Workbook");
    await expect(page.locator("#resources")).not.toContainText("Flashcards");
    if (!lessons) await expect(page.getByText("3 flashcards")).toBeVisible();
  }
});
