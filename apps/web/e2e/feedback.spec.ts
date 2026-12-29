import { randomUUID } from "node:crypto";
import { expect, test, type Browser } from "@playwright/test";
import { supabaseConfigured } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";

/**
 * Send feedback, from the account menu to the admin's inbox and back: the member's words arrive with the page they were
 * on, nobody else's account shows them, and "Handled" in the admin shows on the member's page. Local part only: the
 * admin opens there without sign-in, and everything is in memory.
 */
async function member(browser: Browser, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openApp(page, path);
  return page;
}

test.describe("Feedback / complaints", () => {
  test.beforeEach(() => {
    test.skip(supabaseConfigured() || !!process.env.PLAYWRIGHT_BASE_URL, "Local part only: it writes messages and opens the admin");
  });

  test("FEEDBACK-001 feedback reaches the admin with its page, and the member sees it handled", async ({ browser }) => {
    const words = `The saved list could be sorted by deadline. ${randomUUID()}`;
    const page = await member(browser, "/app/saved");
    await page.getByRole("button", { name: "Profile menu" }).click();
    await page.getByRole("menuitem", { name: "Feedback / complaints" }).click();
    await expect(page.getByRole("heading", { name: "Feedback / complaints", level: 1 })).toBeVisible();
    await expect(page.getByText("the page you came from (/app/saved)")).toBeVisible();

    const send = page.getByRole("button", { name: "Send", exact: true });
    const problem = page.locator("form").getByRole("alert");
    await send.click();
    await expect(problem).toHaveText("Pick what it's about.");
    await page.getByRole("button", { name: "Idea", exact: true }).click();
    await page.getByLabel("Your message").fill("Short");
    await send.click();
    await expect(problem).toContainText("Write at least 10 characters");
    await page.getByLabel("Your message").fill(words);
    await send.click();
    const mine = page.getByRole("region", { name: "What you sent" }).getByRole("listitem").filter({ hasText: words });
    await expect(mine).toContainText("Idea");
    await expect(mine).toContainText("Received");
    await expect(page.getByLabel("Your message")).toHaveValue("");

    const other = await member(browser, "/app/feedback");
    await expect(other.getByRole("button", { name: "Send", exact: true })).toBeVisible();
    await expect(other.getByText(words)).toHaveCount(0);

    await other.goto("/platform/jobs-lake/feedback");
    const row = other.getByRole("listitem").filter({ hasText: words });
    await expect(row).toContainText("from /app/saved");
    await row.getByRole("button", { name: "Mark handled" }).click();
    await expect(row).toHaveCount(0);
    await other.getByLabel("Status").selectOption("handled");
    await expect(row.getByRole("button", { name: "Open again" })).toBeVisible();

    await page.reload();
    await expect(mine).toContainText("Handled");
  });

  test("FEEDBACK-002 a send that fails keeps the words, and pressing Send again sends them once", async ({ browser }) => {
    const words = `Search is quick on my phone. ${randomUUID()}`;
    const page = await member(browser, "/app/feedback");
    let lost = false;
    // The first press reaches the server, but its answer never arrives.
    await page.route("**/api/feedback", async (route) => {
      if (route.request().method() !== "POST" || lost) return route.continue();
      lost = true;
      await route.fetch();
      await route.abort();
    });
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    await page.getByLabel("Your message").fill(words);
    const send = page.getByRole("button", { name: "Send", exact: true });
    await send.click();
    await expect(page.locator("form").getByRole("alert")).toContainText("Couldn't send it");
    await expect(page.getByLabel("Your message")).toHaveValue(words);
    await send.click();
    await expect(page.getByRole("listitem").filter({ hasText: words })).toHaveCount(1);
  });

  test("FEEDBACK-003 on a phone, Feedback / complaints and Ask Wonder are in the account menu, not over the page", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, "/app/saved");
    const avatar = page.getByRole("button", { name: "Profile menu" });
    await expect(avatar).toBeVisible();
    // The page has asked which buttons to show: nothing floats once it knows.
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: "Feedback / complaints" })).toBeHidden();
    await expect(page.getByRole("link", { name: "Ask Wonder" })).toBeHidden();
    await avatar.click();
    await expect(page.getByRole("menuitem", { name: "Feedback / complaints" })).toHaveCount(1);
    await page.getByRole("menuitem", { name: "Ask Wonder" }).click();
    await expect(page).toHaveURL(/\/app\/ask$/);
  });
});
