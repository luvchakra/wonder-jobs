import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { supabaseConfigured } from "./fixtures/auth";

/**
 * The privacy notice is enforced by the server: until a member accepts the version in force, nothing of theirs is read
 * or saved, on the first screens too. Local part (memory only): a new account that hasn't answered it.
 */
test.skip(supabaseConfigured(), "Runs on the local, in-memory server.");

for (const start of ["/start", "/onboarding", "/app/jobs"]) {
  test(`PRIVACY-001 ${start}: refused until accepted, then opens`, async ({ page }) => {
    const id = `u-e2e-${randomBytes(6).toString("hex")}`;
    await page.addInitScript((u) => (document.cookie = `wj_user=${u}; Path=/; SameSite=Lax`), id);
    await page.goto(start);
    const notice = page.getByRole("dialog", { name: "Before you continue" });
    await expect(notice).toBeVisible();
    expect((await page.request.get("/api/state")).status()).toBe(428);
    expect((await page.request.put("/api/state", { data: { docs: { "wj.ui": { state: {}, version: 1 } } } })).status()).toBe(428);

    // Not agreeing still leaves a way to take or delete the account's data.
    await notice.getByText("Don't agree?").click();
    await expect(notice.getByRole("button", { name: "Download my data" })).toBeVisible();
    await notice.getByRole("button", { name: "Delete account" }).click();
    await expect(page.getByRole("dialog", { name: "Delete your account?" })).toBeVisible();
    await page.getByRole("button", { name: "Keep my account" }).click();

    await notice.getByRole("checkbox").check();
    await notice.getByRole("radio", { name: "I'm 18 or older." }).check();
    await notice.getByRole("button", { name: "Accept and continue" }).click();
    await expect(notice).toBeHidden();
    await expect.poll(async () => (await page.request.get("/api/state")).status()).toBe(200);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(notice).toBeHidden();
  });
}
