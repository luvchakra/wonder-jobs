import type { Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { test, expect, createTestAccount, deleteTestAccount, signInThroughUI, supabaseConfigured } from "./fixtures/auth";
import { testPassword, uniqueTestEmail } from "./utils/testUser";

/**
 * Sign-in emails, from the form to the inbox (WJ-1370, WJ-1371). Only against the throwaway database, whose emails land
 * in its own mail catcher and reach nobody; its Auth refuses direct requests exactly as the live one does (config.jsonc).
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const local = /^http:\/\/(127\.0\.0\.1|localhost):/.test(url);
const MAIL = "http://127.0.0.1:54324/api/v1";

test.describe.configure({ mode: "serial" });
test.skip(!local || !supabaseConfigured(), "Needs the throwaway database and its mail catcher.");

let admin: SupabaseClient;
const made: string[] = [];
const wonderjobs = () => admin.schema("wonderjobs");
const forgetCounts = () => wonderjobs().from("sign_in_emails").delete().gt("id", 0);

test.beforeEach(async () => {
  admin ??= createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  // Every test here asks from one address; each starts with nothing counted.
  await forgetCounts();
});
test.afterAll(async () => {
  test.setTimeout(60_000);
  for (const id of made) await deleteTestAccount(id);
});

/** The link in the newest email to this address. */
async function linkFor(to: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const found = (await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: { ID: string }[] };
    expect(found.messages.length).toBeGreaterThan(0);
    const mail = (await (await fetch(`${MAIL}/message/${found.messages[0].ID}`)).json()) as { HTML: string };
    link = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(mail.HTML)?.[1]?.replace(/&amp;/g, "&") ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 20_000 });
  return link;
}
const mailCount = async (to: string) => ((await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: unknown[] }).messages.length;

async function askForLink(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: /email me a sign-in link/i }).click();
}

test("a robot asking Supabase Auth directly is refused, and no email goes out", async () => {
  const email = uniqueTestEmail("robot");
  const headers = { "content-type": "application/json", apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! };
  for (const path of ["otp", "recover", "signup", "token?grant_type=password"]) {
    const res = await fetch(`${url}/auth/v1/${path}`, { method: "POST", headers, body: JSON.stringify({ email, password: testPassword() }) });
    expect(res.status, path).toBe(400);
    expect(((await res.json()) as { error_code: string }).error_code, path).toBe("captcha_failed");
  }
  expect(await mailCount(email)).toBe(0);
});

test("signing up, a sign-in link and a password reset all work through the forms", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = uniqueTestEmail("signup");
  await page.goto("/sign-up");
  await page.getByLabel("Your name").fill("Test Candidate");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(testPassword());
  await page.getByRole("button", { name: /get started/i }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();
  await page.goto(await linkFor(email));
  await page.waitForURL(/\/(start|onboarding|app)/, { timeout: 30_000 });
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = data.users.find((u) => u.email === email)!;
  made.push(user.id);
  expect(user.user_metadata.full_name).toBe("Test Candidate");

  const other = await browser.newContext();
  const p2 = await other.newPage();
  await askForLink(p2, email);
  await expect(p2.getByText("Check your inbox")).toBeVisible();
  await expect.poll(() => mailCount(email)).toBe(2);
  await p2.goto(await linkFor(email));
  await p2.waitForURL(/\/(start|onboarding|app)/, { timeout: 30_000 });
  await other.close();

  const third = await browser.newContext();
  const p3 = await third.newPage();
  await p3.waitForTimeout(1_100); // the account's own one-second gap between emails here
  await p3.goto("/forgot-password");
  await p3.getByLabel("Email").fill(email);
  await p3.getByRole("button", { name: "Send reset link" }).click();
  await expect(p3.getByText(/a reset link is on its way/)).toBeVisible();
  await expect.poll(() => mailCount(email)).toBe(3);
  await p3.goto(await linkFor(email));
  await p3.waitForURL(/\/reset-password/, { timeout: 30_000 });
  await third.close();
});

test("an address that has had its hour's emails is told so, and a member still gets one when new addresses are used up", async ({ page }) => {
  const member = await createTestAccount("member");
  made.push(member.id);
  const flood = Array.from({ length: 30 }, (_, i) => ({ address_hash: `flood-${i}`, network_hash: `flood-${i}`, newcomer: true }));
  expect((await wonderjobs().from("sign_in_emails").insert(flood)).error).toBeNull();
  const stranger = uniqueTestEmail("stranger");
  await askForLink(page, stranger);
  await expect(page.locator("form").getByRole("alert")).toContainText("Sign up with Google, or try again later");
  expect(await mailCount(stranger)).toBe(0);
  await askForLink(page, member.email);
  await expect(page.getByText("Check your inbox")).toBeVisible();
  await expect.poll(() => mailCount(member.email)).toBe(1);

  for (let i = 0; i < 4; i++) await page.request.post("/api/sign-in?do=recover", { data: { email: member.email } });
  await askForLink(page, member.email);
  await expect(page.locator("form").getByRole("alert")).toContainText("already sent several emails to this address");
});

test("changing the sign-in email needs both links, then the new address signs in and the old one doesn't", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const account = await createTestAccount("change");
  made.push(account.id);
  const org = `org_e2e_${account.id.slice(0, 8)}`;
  expect((await wonderjobs().from("hiring_orgs").insert({ id: org, name: "Email change test", created_by: account.id })).error).toBeNull();
  expect((await wonderjobs().from("hiring_members").insert({ org_id: org, tenant_id: account.id, role: "owner", email: account.email })).error).toBeNull();
  const next = uniqueTestEmail("changed");

  await signInThroughUI(page, account);
  await page.goto("/app/profile");
  await page.getByRole("button", { name: "Change sign-in email" }).click();
  await page.getByLabel("New email").fill(next);
  await page.getByRole("button", { name: "Send links" }).click();
  await expect(page.getByText(/Open both within an hour/)).toBeVisible();

  await page.goto(await linkFor(next));
  await expect(page.getByRole("heading", { name: "One more link to open" })).toBeVisible();
  // One link alone changes nothing.
  expect((await admin.auth.admin.getUserById(account.id)).data.user?.email).toBe(account.email);

  await page.goto(await linkFor(account.email));
  await page.waitForURL(/\/app\/profile/, { timeout: 30_000 });
  await expect(page.locator("#sign-in-email")).toContainText(next);
  expect((await wonderjobs().from("hiring_members").select("email").eq("org_id", org).single()).data?.email).toBe(next);

  const fresh = await browser.newContext();
  const p = await fresh.newPage();
  await p.goto("/sign-in");
  await p.getByLabel("Email").fill(account.email);
  await p.getByLabel("Password", { exact: true }).fill(account.password);
  await p.getByRole("button", { name: "Sign in" }).click();
  await expect(p.locator("form").getByRole("alert")).toContainText("don't match");
  await signInThroughUI(p, { email: next, password: account.password });
  await fresh.close();
  await wonderjobs().from("hiring_orgs").delete().eq("id", org);
});
