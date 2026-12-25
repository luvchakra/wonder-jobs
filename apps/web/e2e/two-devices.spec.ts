import { expect, test, type Browser, type Page } from "@playwright/test";
import { supabaseConfigured } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";

/**
 * One account open on two devices (WJ-1340): each saves without knowing what the other changed, and both changes stay.
 * Two browser contexts, so each has its own storage and its own open page. Local part only: it signs in by cookie.
 */
async function sameAccount(browser: Browser, first: Page, path: string): Promise<Page> {
  const context = await browser.newContext();
  await context.addCookies(await first.context().cookies()); // signed in as the same account; storage starts empty
  const page = await context.newPage();
  await page.goto(path);
  return page;
}

type Docs = Record<string, { state: { state: { saved?: Record<string, string>; roles?: { title: string }[]; onboarded?: boolean } } }>;
// Retried once when the server has just closed the connection this test left idle past Node's 5 seconds (ECONNRESET), as a browser does.
const account = async (page: Page) => ((await (await page.request.get("/api/state", { maxRetries: 1 })).json()) as { docs: Docs }).docs;
const saved = async (page: Page) => Object.keys((await account(page))["wj.jobs"]?.state.state.saved ?? {}).sort();

test.describe("Two devices", () => {
  test.beforeEach(() => {
    test.skip(supabaseConfigured() || !!process.env.PLAYWRIGHT_BASE_URL, "Local part only: it signs in by cookie");
  });

  test("SYNC-001 jobs unsaved on one device and on the other both stay unsaved, and nothing else changes", async ({ page, browser }) => {
    await openApp(page, "/app/saved");
    await expect.poll(() => saved(page).then((s) => s.length)).toBe(3);
    const phone = await sameAccount(browser, page, "/app/saved");
    const unsave = (p: Page) => p.getByRole("button", { name: "Remove from saved" });
    await expect(unsave(page)).toHaveCount(3);
    await expect(unsave(phone)).toHaveCount(3);

    // The phone lets the first go; the computer, which hasn't seen that, the last.
    await unsave(phone).first().click();
    await expect.poll(() => saved(phone).then((s) => s.length)).toBe(2);
    const afterPhone = await saved(phone);
    await expect(unsave(page)).toHaveCount(3);
    await unsave(page).last().click();
    await expect.poll(() => saved(page).then((s) => s.length)).toBe(1);
    expect(afterPhone).toEqual(expect.arrayContaining(await saved(page)));
    // The computer now shows what the account holds, without a reload.
    await expect(unsave(page)).toHaveCount(1);
    await phone.reload();
    await expect(unsave(phone)).toHaveCount(1);
    await phone.context().close();
  });
});
