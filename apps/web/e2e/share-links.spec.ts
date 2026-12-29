import { expect, test } from "@playwright/test";
import { openApp } from "./fixtures/sample";

test("SHARED-005 a job's shared link is its public address and nothing else, on every way to share it", async ({ page, context }, info) => {
  info.skip(!!process.env.PLAYWRIGHT_BASE_URL || !["chromium", "Mobile Chrome"].includes(info.project.name), "The sample jobs, in Chromium");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openApp(page, "/app/jobs");
  await page.getByRole("list", { name: "Job results" }).getByRole("button", { name: /^Share .+ at / }).first().click({ timeout: 20_000 });
  const sheet = page.getByRole("dialog", { name: "Share this job" });
  const bare = /^http:\/\/localhost:\d+\/j\/[^/?#&]+$/;
  const facebook = await sheet.getByRole("link", { name: "Facebook" }).getAttribute("href");
  expect(new URL(facebook!).searchParams.get("u")).toMatch(bare);
  await sheet.getByRole("button", { name: "Copy link" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(bare);
});
