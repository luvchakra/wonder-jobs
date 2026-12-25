import { expect, test } from "@playwright/test";
import { supabaseConfigured } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";

/** Request a course: what Skill Up already has shows as it's typed, a new request reaches the admin, and their answer reaches the member. */
test.beforeEach(() => {
  test.skip(supabaseConfigured() || !!process.env.PLAYWRIGHT_BASE_URL, "Local part only: it writes requests and opens the admin");
});

test("COURSE-REQ-001 a course that exists is offered before a request is sent", async ({ page }) => {
  await openApp(page, "/app/skill-up");
  await page.getByRole("link", { name: "Request a course", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Request a course" })).toBeVisible();
  await page.getByLabel("What would you like to learn?").fill("Learn Kubernetes");
  const found = page.locator("form").getByRole("status");
  await expect(found).toContainText("Skill Up already has this");
  await expect(found.getByRole("link", { name: /Kubernetes in Practice/ })).toHaveAttribute("href", "/app/skill-up/courses/kubernetes-in-practice");
  await expect(page.getByRole("button", { name: "Send the request anyway" })).toBeVisible();
  await page.getByLabel("What would you like to learn?").fill("Photoshop");
  await expect(found).toBeEmpty();
});

test("COURSE-REQ-002 a request goes from an empty search to the admin and back", async ({ page }) => {
  const topic = `Origami ${crypto.randomUUID().slice(0, 8)}`;
  await openApp(page, "/app/skill-up");
  await page.getByRole("searchbox", { name: "Search courses and lessons" }).fill(topic);
  await page.getByRole("link", { name: "Request this course" }).click();
  await expect(page.getByLabel("What would you like to learn?")).toHaveValue(topic);
  const send = page.getByRole("button", { name: "Send request" });
  await send.click();
  await expect(page.getByLabel("What should it cover?")).toBeFocused();
  await expect(page.locator("form").getByRole("alert")).toHaveText("Name a few things the course should teach.");
  await page.getByLabel("What should it cover?").fill("Folds, cranes and boxes");
  await page.getByLabel("Level").selectOption("beginner");
  await send.click();
  const mine = page.getByRole("region", { name: "Your requests" }).getByRole("listitem").filter({ hasText: topic });
  await expect(mine).toContainText("Received");

  await page.goto("/platform/jobs-lake/course-requests");
  const row = page.getByRole("listitem").filter({ hasText: topic });
  await expect(row).toContainText("Folds, cranes and boxes");
  await expect(row).toContainText("Beginner");
  await row.getByLabel(`Status of ${topic}`).selectOption("added");
  await row.getByLabel("The course that answers it").selectOption("quantum-programming");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row).toHaveCount(0);

  await page.goto("/app/skill-up/request");
  await expect(mine).toContainText("Added");
  await expect(mine.getByRole("link", { name: /^Open / })).toHaveAttribute("href", "/app/skill-up/courses/quantum-programming");
});
