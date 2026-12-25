import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { AUTH_COOKIE, fromBase64Url, joinChunks } from "../src/lib/auth/config";
import { UI_PREVIEW_KEY } from "../src/domain/platform/ui";
import { test, expect, signInThroughUI, skipOnboardingIfShown, supabaseConfigured } from "./fixtures/auth";

/**
 * Sign out, from every place it appears: the avatar's menu (sidebar, tablet, phone, a phone on its side, in each look),
 * the phone's round menu button, the privacy notice and the suspended account's message. Each time the session is over
 * on the server as well as in this browser, and a signed-in page asks for sign-in again.
 */
test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "") || !supabaseConfigured(), "Needs the throwaway database.");
// Each case sets its own screen size, so the phone project would only repeat them.
test.beforeEach(({}, info) => test.skip(info.project.name !== "chromium", "Phone sizes are covered in this file."));

const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

/** The session this browser holds, read from its cookies as the server reads it. */
async function session(page: Page): Promise<{ access_token: string; refresh_token: string }> {
  const jar = new Map((await page.context().cookies()).map((c) => [c.name, decodeURIComponent(c.value)]));
  const raw = joinChunks((n) => jar.get(n), AUTH_COOKIE);
  expect(raw, "signed in: the browser holds a session").not.toBeNull();
  return JSON.parse(raw!.startsWith("{") ? raw! : fromBase64Url(raw!));
}

/** Loads the page from its address, so the browser keeps its own copy: what Back shows after signing out. */
async function reopen(page: Page) {
  await page.reload();
  await skipOnboardingIfShown(page);
}

/** Presses Sign out where it is on screen, then checks that the session has really ended. */
async function pressAndCheck(page: Page, press: () => Promise<void>) {
  const before = await session(page);
  await press();
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toBe("/");

  // This browser forgot the account.
  expect((await page.context().cookies()).filter((c) => c.name.startsWith(AUTH_COOKIE) || c.name === "wj_user")).toEqual([]);
  expect((await page.request.get("/api/state")).status()).toBe(401);
  // The server ended the session: a copy of it can't be renewed.
  const renewed = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
    body: JSON.stringify({ refresh_token: before.refresh_token }),
  });
  expect(renewed.ok, "the old session can't be renewed").toBe(false);

  // Neither Back nor the address opens a signed-in page.
  await page.goBack();
  await expect(page).toHaveURL(/\/sign-in/);
  for (const path of ["/app/jobs", "/app/profile", "/onboarding"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in/);
  }
}

const SCREENS = [
  { name: "computer", size: { width: 1280, height: 720 }, menu: "Profile menu" },
  { name: "tablet", size: { width: 820, height: 1180 }, menu: "Profile menu" },
  { name: "phone", size: { width: 375, height: 667 }, menu: "Profile menu" },
  { name: "phone on its side", size: { width: 740, height: 360 }, menu: "Profile menu" },
] as const;

for (const look of ["1", "2", "3"] as const) {
  for (const screen of SCREENS) {
    test(`SIGNOUT-001 avatar menu, look ${look}, ${screen.name}`, async ({ page, account }) => {
      await page.setViewportSize(screen.size);
      await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [UI_PREVIEW_KEY, look]);
      await signInThroughUI(page, account);
      await skipOnboardingIfShown(page);
      await reopen(page);
      await pressAndCheck(page, async () => {
        await page.getByRole("button", { name: screen.menu }).click();
        await page.getByRole("menuitem", { name: "Sign out" }).click();
      });
    });
  }
}

test("SIGNOUT-002 the phone's round menu button", async ({ page, account }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [UI_PREVIEW_KEY, "1"]);
  await signInThroughUI(page, account);
  await skipOnboardingIfShown(page);
  await pressAndCheck(page, async () => {
    await page.getByRole("button", { name: "Quick actions" }).click();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
  });
});

test("SIGNOUT-003 the privacy notice, not accepted", async ({ page, account }) => {
  await admin().schema("wonderjobs").from("consent_records").delete().eq("tenant_id", account.id);
  await signInThroughUI(page, account);
  await pressAndCheck(page, () => page.getByRole("dialog", { name: "Before you continue" }).getByRole("button", { name: "Sign out" }).click());
});

test("SIGNOUT-004 a suspended account", async ({ page, account }) => {
  const db = admin().schema("wonderjobs");
  const where = { tenant_id: "__platform__", store: "wj.suspensions" };
  await db.from("tenants").upsert({ id: where.tenant_id }, { onConflict: "id" });
  const had = (await db.from("app_state").select("state, version").match(where).maybeSingle()).data;
  const people = { ...had?.state?.people, [account.id]: { id: "sus-e2e", name: "Test", reason: "A test.", by: "e2e", at: new Date().toISOString() } };
  const { error } = await db.from("app_state").upsert({ ...where, state: { ...had?.state, people }, version: (had?.version ?? 0) + 1 });
  expect(error).toBeNull();
  await signInThroughUI(page, account);
  const message = page.getByRole("dialog", { name: "Your account is suspended" });
  // The server reads the list again within 15 seconds.
  await expect(async () => {
    await page.reload();
    await expect(message).toBeVisible({ timeout: 4_000 });
  }).toPass({ timeout: 40_000 });
  await pressAndCheck(page, () => message.getByRole("button", { name: "Sign out" }).click());
});

test("SIGNOUT-005 the Auth service doesn't answer: this browser is still signed out", async ({ page, account }) => {
  await signInThroughUI(page, account);
  await skipOnboardingIfShown(page);
  await page.route("**/auth/v1/logout**", () => {}); // never answered
  await page.getByRole("button", { name: "Profile menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toBe("/");
  await page.goto("/app/jobs");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("SIGNOUT-006 another tab left open asks for sign-in when it is shown again", async ({ page, account, context }) => {
  await signInThroughUI(page, account);
  await skipOnboardingIfShown(page);
  const other = await context.newPage();
  await other.goto("/app/profile");
  await expect(other.getByRole("button", { name: "Download my data" })).toBeVisible();
  await page.getByRole("button", { name: "Profile menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 20_000 }).toBe("/");
  await other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(other).toHaveURL(/\/sign-in/);
});
