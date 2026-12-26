import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { test, expect, createTestAccount, deleteTestAccount, signInThroughUI, supabaseConfigured } from "./fixtures/auth";
import { testPassword, uniqueTestEmail } from "./utils/testUser";
import { ERASE_PHRASE } from "../src/content/privacy";

/** Where a new member came from (WORKS-99), from the first page to the saved row. Only against the throwaway database and its mail catcher. */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const MAIL = "http://127.0.0.1:54324/api/v1";
test.describe.configure({ mode: "serial" });
test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url) || !supabaseConfigured(), "Needs the throwaway database and its mail catcher.");

let admin: SupabaseClient;
const made: string[] = [];
const db = () => admin.schema("wonderjobs");
const savedFor = async (id: string) => (await db().from("member_sources").select("source, medium, campaign, landing").eq("tenant_id", id).maybeSingle()).data;
const idOf = async (email: string) => (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email)?.id;

test.beforeEach(async () => {
  admin ??= createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  await db().from("sign_in_emails").delete().gt("id", 0);
});
test.afterAll(async () => {
  test.setTimeout(60_000);
  for (const id of made) await deleteTestAccount(id);
});

test("signing up by email saves the tagged link, whatever browser opens the confirmation", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = uniqueTestEmail("source");
  await page.goto("/about?utm_source=youtube&utm_medium=video&utm_campaign=ww-p1");
  await page.goto("/sign-up?utm_source=linkedin"); // a later page of the same visit changes nothing
  await page.getByLabel("Your name").fill("Test Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(testPassword());
  await page.getByRole("button", { name: "Get Started" }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();
  const id = (await idOf(email))!;
  made.push(id);
  const first = { source: "youtube", medium: "video", campaign: "ww-p1", landing: "/about" };
  await expect.poll(() => savedFor(id)).toEqual(first);

  let link = "";
  await expect(async () => {
    const found = (await (await fetch(`${MAIL}/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()) as { messages: { ID: string }[] };
    const mail = (await (await fetch(`${MAIL}/message/${found.messages[0].ID}`)).json()) as { HTML: string };
    link = /href="([^"]*\/auth\/v1\/verify[^"]*)"/.exec(mail.HTML)![1].replace(/&amp;/g, "&");
  }).toPass({ timeout: 20_000 });
  const other = await browser.newContext();
  const p = await other.newPage();
  await p.goto(link);
  await expect.poll(async () => !!(await admin.auth.admin.getUserById(id)).data.user?.email_confirmed_at).toBe(true);
  await other.close();
  expect(await savedFor(id)).toEqual(first);
});

test("signing in for the first time saves it once; a later link changes nothing; it is in the download and goes with the account", async ({ page, context }) => {
  test.setTimeout(150_000);
  // Google's way in: the account appears already confirmed, and the same tab comes back signed in.
  const account = await createTestAccount("source-in");
  made.push(account.id);
  await db().from("consent_records").delete().eq("tenant_id", account.id);
  await page.goto("/?utm_source=ig&utm_medium=social&utm_content=link_in_bio");
  await signInThroughUI(page, account);
  await page.getByLabel("I'm 18 or older.").check();
  await page.getByRole("button", { name: "Agree and continue" }).click();
  const first = { source: "instagram", medium: "profile", campaign: "bio", landing: "/" };
  await expect.poll(() => savedFor(account.id)).toEqual(first);
  expect(await page.evaluate(() => sessionStorage.getItem("wj-came-from"))).toBeNull();
  expect(JSON.stringify(await context.cookies())).not.toContain("came-from");

  const again = { source: "google", medium: "", campaign: "", landing: "/" };
  expect((await page.request.post("/api/member-source", { data: again })).status()).toBe(204);
  expect(await savedFor(account.id)).toEqual(first);
  expect(((await (await page.request.get("/api/privacy/export")).json()) as { cameFrom: unknown }).cameFrom).toMatchObject(first);

  expect((await page.request.post("/api/privacy/erase", { data: { confirm: ERASE_PHRASE } })).ok()).toBe(true);
  expect(await savedFor(account.id)).toBeNull();
});

test("nothing is saved for an older account, and a browser can't send what isn't on the lists", async () => {
  const save = (id: string, source: string) => db().rpc("save_member_source", { p_id: id, p_email: null, p_source: source, p_medium: "", p_campaign: "", p_landing: "/" });
  const account = await createTestAccount("source-old");
  made.push(account.id);
  expect((await save(account.id, "made-up")).error).not.toBeNull();
  const pg = new Client({ connectionString: "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await pg.connect();
  await pg.query("update auth.users set created_at = now() - interval '25 hours' where id = $1", [account.id]);
  await pg.end();
  expect((await save(account.id, "google")).error).toBeNull();
  expect(await savedFor(account.id)).toBeNull();
  // The public key reaches neither the table nor the function.
  const visitor = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } }).schema("wonderjobs");
  expect((await visitor.from("member_sources").select("source")).error).not.toBeNull();
  expect((await visitor.rpc("save_member_source", { p_id: account.id, p_email: null, p_source: "google", p_medium: "", p_campaign: "", p_landing: "/" })).error).not.toBeNull();
});
