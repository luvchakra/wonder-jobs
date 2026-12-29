import { test as base, expect, chromium, type BrowserContext, type Page, type Route } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openApp } from "./fixtures/sample";
import { sampleDocs } from "./fixtures/sampleDocs";

/**
 * JobsApply end to end (spec §118–§141). The WonderWorks helper (the real MV3 extension) is loaded
 * into Chromium; employers' pages are WonderWorks' own mock portals (`e2e/fixtures/portals`), served
 * by request interception — no real employer site is ever contacted and nothing is submitted
 * anywhere (§150). The sample candidate (fixtures/sample.ts) and its "Razorpay" application, whose
 * Application Pack already has a résumé, cover letter and answers.
 *
 * The test build of the extension differs from the shipped one in exactly two ways, both written
 * below: it talks to the server under test, and it has host access to the mock employer hosts (the
 * stand-in for the candidate choosing "Allow on this site", a browser permission prompt automation
 * can't click).
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3211";
const PORTALS = path.join(__dirname, "fixtures/portals");
const EXT_SRC = path.resolve(__dirname, "../../../extension");
const CHROMIUM = process.env.PW_CHROMIUM_PATH || (fs.existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

const JOB = "job_razorpay_spm";
const APPLY = `/app/jobs/${JOB}/apply`;

/** Which mock portal answers a URL. `employerPage` is what the sample job's own apply link serves in a given test. */
function portalFor(url: URL, employerPage: string): string | null {
  if (url.pathname === "/__portal/_submit.js") return "_submit.js";
  if (url.hostname === "evil-redirect.test") return "mock-evil.html";
  // A job board's redirect that lands on a site the application didn't name (WJ-236).
  if (url.hostname === "careers.redirected.test") return "mock-generic.html";
  if (url.hostname === "himalayas.app") return "mock-board.html";
  if (url.hostname === "boards.greenhouse.io") return "mock-greenhouse.html";
  if (url.hostname === "jobs.lever.co") return "mock-lever.html";
  if (url.hostname === "jobs.ashbyhq.com") return "mock-ashby.html";
  if (url.hostname.endsWith(".myworkdayjobs.com")) return "mock-workday.html";
  if (url.hostname.startsWith("careers.") || url.hostname === "jobs.example") return employerPage;
  return null;
}

async function servePortals(ctx: BrowserContext, employerPage: () => string) {
  await ctx.route(/^https:\/\//, async (route: Route) => {
    const url = new URL(route.request().url());
    const file = portalFor(url, employerPage());
    if (!file) return route.abort();
    await route.fulfill({ status: 200, contentType: file.endsWith(".js") ? "application/javascript" : "text/html; charset=utf-8", body: fs.readFileSync(path.join(PORTALS, file), "utf8") });
  });
}

/** `everySite: false` keeps the shipped site access: the four application systems and WonderWorks, nothing else. */
function buildTestExtension({ everySite = true } = {}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wj-helper-"));
  fs.cpSync(EXT_SRC, dir, { recursive: true });
  const origin = new URL(BASE).origin;
  const m = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  m.host_permissions.push(`${origin}/*`, ...(everySite ? ["https://*/*"] : []));
  m.content_scripts[0].matches.push(`${origin}/*`);
  if (everySite) m.content_scripts[1].matches.push("https://*/*");
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(m, null, 2));
  fs.writeFileSync(path.join(dir, "config.js"), `export const WONDERJOBS_ORIGINS = [${JSON.stringify(origin)}];\n`);
  return dir;
}

type Fixtures = { context: BrowserContext; page: Page; portal: { set: (file: string) => void } };

const test = base.extend<Fixtures>({
  portal: [async ({}, use) => {
    let file = "mock-greenhouse.html";
    await use({ set: (f) => (file = f) });
    void file;
  }, { scope: "test" }],
  context: async ({ portal }, use, info) => {
    info.skip(info.project.name !== "chromium", "The helper runs in desktop Chromium");
    let current = "mock-greenhouse.html";
    const origSet = portal.set;
    portal.set = (f) => {
      current = f;
      origSet(f);
    };
    const ext = buildTestExtension();
    const ctx = await chromium.launchPersistentContext("", {
      executablePath: CHROMIUM,
      headless: true,
      viewport: { width: 1280, height: 900 },
      acceptDownloads: true,
      permissions: ["clipboard-read", "clipboard-write"],
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    await servePortals(ctx, () => current);
    if (!ctx.serviceWorkers().length) await ctx.waitForEvent("serviceworker", { timeout: 15_000 });
    // The page the helper opens when it is installed: it does nothing until the candidate agrees there.
    const isWelcome = (p: Page) => p.url().includes("/welcome/welcome.html");
    const welcome = ctx.pages().find(isWelcome) ?? (await ctx.waitForEvent("page", { predicate: isWelcome, timeout: 15_000 }));
    await welcome.getByRole("button", { name: "Agree and turn on" }).click();
    await expect(welcome.getByRole("heading", { name: "The helper is on" })).toBeVisible();
    await welcome.close();
    await use(ctx);
    await ctx.close();
    fs.rmSync(ext, { recursive: true, force: true });
  },
  page: async ({ context }, use) => {
    const p = context.pages()[0] ?? (await context.newPage());
    await use(p);
  },
});

/* ------------------------------------------------------------------ steps */

/**
 * The apply page, for a candidate whose "Fill forms" is Ask, so each journey can watch the panel before anything is
 * filled. Filling by itself is the default since WJ-910; `fill: "automatic"` keeps it.
 */
async function openApply(page: Page, fill: "ask" | "automatic" = "ask") {
  await openApp(page, APPLY, fill === "ask" ? { automation: { fill_application: "ask" } } : {});
  await expect(page.getByRole("heading", { name: "How would you like to apply?" })).toBeVisible({ timeout: 30_000 });
}

/** Start with the browser helper; returns the employer tab it opened. */
async function startWithHelper(page: Page, context: BrowserContext): Promise<Page> {
  // The helper is the default way to apply, set once in Automation (WJ-272) and shown as a summary line.
  await expect(page.getByText("Fill it in with the browser helper", { exact: true })).toBeVisible();
  const [employer] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Start application" }).click()]);
  await employer.waitForLoadState("domcontentloaded");
  await expect(employer).toHaveURL(/^https:\/\//, { timeout: 15_000 });
  return employer;
}

const panel = (employer: Page) => employer.locator("#wonderjobs-autofill-root");

async function sessionJson(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const r = await fetch("/api/jobs-apply/sessions", { cache: "no-store" });
    const list = (await r.json()) as { sessions: { id: string }[] };
    const full = await Promise.all(list.sessions.map((s) => fetch(`/api/jobs-apply/sessions/${s.id}`, { cache: "no-store" }).then((x) => x.text())));
    return full.join("\n");
  });
}

/* ------------------------------------------------------------- agreement */

test("WJ-1550: the helper reads, sends and fills nothing until the person agrees; Disconnect takes it back", async ({}, info) => {
  test.skip(info.project.name !== "chromium", "The helper runs in desktop Chromium");
  test.setTimeout(90_000);
  const ext = buildTestExtension();
  const ctx = await chromium.launchPersistentContext("", { executablePath: CHROMIUM, headless: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  try {
    await servePortals(ctx, () => "mock-greenhouse.html");
    const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker", { timeout: 15_000 }));
    const base = `chrome-extension://${new URL(worker.url()).host}`;
    const isWelcome = (p: Page) => p.url().startsWith(`${base}/welcome/`);
    const welcome = ctx.pages().find(isWelcome) ?? (await ctx.waitForEvent("page", { predicate: isWelcome, timeout: 15_000 }));
    await expect(welcome.getByRole("heading", { name: "Before the helper starts" })).toBeVisible();

    // Signed in, a WonderWorks page and an employer's form open: the helper asks WonderWorks for nothing.
    const tokens: string[] = [];
    ctx.on("request", (r) => void (r.url().includes("/api/extension/") && tokens.push(r.url())));
    const app = await ctx.newPage();
    await openApp(app, `${BASE}/app`);
    // The Career Profile on the server, where the helper's answers come from.
    const career = await app.request.put(`${BASE}/api/state/wj.career`, { data: { state: JSON.parse(sampleDocs()["wj.career"]) } });
    expect(career.ok()).toBe(true);
    const employer = await ctx.newPage();
    await employer.goto("https://boards.greenhouse.io/example/jobs/1");
    await employer.waitForTimeout(3000);
    await expect(panel(employer)).toHaveCount(0);
    await expect(employer.locator("#first_name")).toHaveValue("");
    expect(tokens).toEqual([]);
    const side = await ctx.newPage();
    await side.goto(`${base}/popup/popup.html`);
    await expect(side.getByRole("button", { name: "Review and turn on" })).toBeVisible();
    await expect(side.getByRole("button", { name: "Fill the form on this tab" })).toBeHidden();
    await welcome.getByRole("button", { name: "Not now" }).click();
    await expect(welcome.getByRole("heading", { name: "The helper stays off" })).toBeVisible();

    // Agreed: the panel turns on by itself and the form is filled.
    await welcome.getByRole("button", { name: "Back" }).click();
    await welcome.getByRole("button", { name: "Agree and turn on" }).click();
    await expect(welcome.getByText("It is connected to your WonderWorks account.")).toBeVisible();
    await expect(side.getByRole("button", { name: "Fill the form on this tab" })).toBeVisible();
    await employer.reload();
    await expect(employer.locator("#first_name")).toHaveValue("Alex", { timeout: 20_000 });

    // Disconnect: off again, and it stays off.
    await side.getByRole("button", { name: "Disconnect" }).click();
    await expect(side.getByRole("button", { name: "Review and turn on" })).toBeVisible();
    await employer.reload();
    await employer.waitForTimeout(3000);
    await expect(employer.locator("#first_name")).toHaveValue("");
    await expect(panel(employer)).toHaveCount(0);
  } finally {
    await ctx.close();
    fs.rmSync(ext, { recursive: true, force: true });
  }
});

/* ---------------------------------------------- the helper by itself (WJ-1551) */

test("WJ-1551: the helper, set up while the Apply page waits, takes over and fills the form a job board leads to", async ({}, info) => {
  test.skip(info.project.name !== "chromium", "The helper runs in desktop Chromium");
  test.setTimeout(120_000);
  // The shipped site access: the helper can't see the job board at all, only the application system it leads to.
  const ext = buildTestExtension({ everySite: false });
  const ctx = await chromium.launchPersistentContext("", { executablePath: CHROMIUM, headless: true, viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
  try {
    await servePortals(ctx, () => "mock-greenhouse.html");
    const isWelcome = (p: Page) => p.url().includes("/welcome/welcome.html");
    const welcome = ctx.pages().find(isWelcome) ?? (await ctx.waitForEvent("page", { predicate: isWelcome, timeout: 15_000 }));
    await welcome.getByRole("button", { name: "Agree and turn on" }).click();
    await expect(welcome.getByRole("heading", { name: "The helper is on" })).toBeVisible();

    // Stands in for "not installed yet": the page's question doesn't reach the helper, nor its answer the page.
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      const w = window as unknown as { helperHidden: boolean };
      w.helperHidden = true;
      for (const name of ["wonderjobs:extension-ping", "wonderjobs:extension-connected"]) window.addEventListener(name, (e) => w.helperHidden && e.stopImmediatePropagation(), true);
    });
    await openApp(page, `${BASE}${APPLY}`, { applyUrls: { [JOB]: "https://himalayas.app/companies/example/jobs/senior-product-manager" } });
    // The page has settled on "no helper here", and offers the setup before starting too.
    await expect(page.getByText("Let Wonder fill the form for you")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Start application" }).click();
    await expect(page.getByRole("heading", { name: "Let Wonder fill this form for you" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "Download the helper" })).toHaveAttribute("href", "/wonderworks-helper.zip");
    await expect(page.getByRole("heading", { name: "Fill the form with Wonder beside you" })).toBeVisible();

    // Now it is there: coming back to the page is enough.
    await page.evaluate(() => {
      (window as unknown as { helperHidden: boolean }).helperHidden = false;
      window.dispatchEvent(new Event("focus"));
    });
    await expect(page.getByText(/This job is listed on himalayas\.app\. Open it and press Apply there/)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Let Wonder fill this form for you" })).toHaveCount(0);

    const [board] = await Promise.all([ctx.waitForEvent("page"), page.getByRole("button", { name: "Open page" }).click()]);
    const [employer] = await Promise.all([ctx.waitForEvent("page"), board.getByRole("link", { name: "Apply now" }).click()]);
    // Nobody presses Fill: the form is this application's, and filled.
    await expect(employer).toHaveURL(/myworkdayjobs\.com/);
    await expect(panel(employer).getByRole("heading", { name: "Apply with Wonder" })).toBeVisible({ timeout: 20_000 });
    await expect(panel(employer).getByText(/✓ [1-9]\d* filled/)).toBeVisible({ timeout: 20_000 });
    expect(await employer.evaluate(() => (window as unknown as { __submits?: number }).__submits ?? 0)).toBe(0);
    await page.bringToFront();
    await expect(page.getByText(/^Workday form/)).toBeVisible({ timeout: 20_000 });
  } finally {
    await ctx.close();
    fs.rmSync(ext, { recursive: true, force: true });
  }
});

/* ------------------------------------------------------- golden journeys */

test.describe("JobsApply with the browser helper", () => {
  test.describe.configure({ timeout: 120_000 });

  test("GJ1 / APPLY-004…060: fill safe fields, stop for what's yours, draft an answer, submit on the employer's site, confirm, tracked", async ({ page, context }) => {
    await openApply(page);
    // Documents and where the form lives are folded under Start.
    await page.getByText("Documents", { exact: true }).click();
    await expect(page.getByRole("radiogroup", { name: "Résumé to use" }).getByText("Tailored résumé for this role (DOCX)")).toBeVisible();
    await page.getByText("Where you'll apply", { exact: true }).click();
    await expect(page.getByText(/the apply link points to|the helper reads the form/)).toBeVisible();
    const employer = await startWithHelper(page, context);

    // The helper read the form and offers to fill — nothing is filled until the candidate chooses Fill (policy "Ask").
    const fill = panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ });
    await expect(fill).toBeVisible({ timeout: 20_000 });
    await expect(employer.locator("#first_name")).toHaveValue("");
    await fill.click();
    await expect(employer.locator("#first_name")).toHaveValue("Alex", { timeout: 15_000 });
    await expect(employer.locator("#last_name")).toHaveValue("Morgan");
    await expect(employer.locator("#email")).toHaveValue("alex.morgan@example.com");
    await expect(employer.locator("#phone")).toHaveValue("+91 90000 00000");
    await expect(employer.locator("#linkedin")).toHaveValue("https://www.linkedin.com/in/example-alex-morgan");
    expect(await employer.locator("#resume").evaluate((el: HTMLInputElement) => el.files?.[0]?.name)).toMatch(/\.docx$/);
    // APPLY-019/052: sensitive questions are never filled.
    await expect(employer.locator("#wa")).toHaveValue("");
    await expect(employer.locator("#gender")).toHaveValue("");
    // APPLY-053 / EXT-010: nothing was submitted.
    expect(await employer.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(0);

    // WonderWorks shows the live state.
    await expect(page.getByTestId("wj-apply-summary")).toContainText(/filled/, { timeout: 15_000 });
    const needs = page.getByRole("heading", { name: /^Needs you/ });
    await expect(needs).toBeVisible();
    await expect(page.getByText("Are you legally authorized to work in India?").first()).toBeVisible();

    // GJ10: work authorization — answered by the candidate on the employer's form; the helper notices only that it has a value.
    await employer.locator("#wa").selectOption("1");
    const openItems = page.getByRole("heading", { name: /^Needs you/ }).locator("xpath=ancestor::*[contains(@class,'wj-card')][1]").locator("ol > li");
    await expect(openItems.filter({ hasText: "Are you legally authorized to work in India?" })).toHaveCount(0, { timeout: 15_000 });
    // The optional equal-opportunity question stays with the candidate, untouched.
    await expect(openItems.filter({ hasText: "Gender" }).getByRole("button", { name: "I've answered it on the form" })).toBeVisible();

    // GJ9 / APPLY-037…041: Wonder drafts, labelled AI-generated; the candidate edits and approves.
    await page.getByRole("button", { name: "Draft with Wonder" }).click();
    await expect(page.getByTestId("wj-ai-label")).toBeVisible({ timeout: 15_000 });
    const answer = page.getByRole("textbox", { name: /Answer to Why do you want to join Example/ });
    await expect(answer).not.toHaveValue("");
    await answer.fill("I want to build Example's identity platform with the team.");
    await page.getByRole("button", { name: "Use answer" }).click();
    // The helper picks up the approved answer and offers to fill it.
    const fillOne = panel(employer).getByRole("button", { name: "Fill 1 field" });
    await expect(fillOne).toBeVisible({ timeout: 15_000 });
    await fillOne.click();
    await expect(employer.locator("#why")).toHaveValue("I want to build Example's identity platform with the team.", { timeout: 10_000 });

    // The candidate submits on the employer's site. Wonder sees the confirmation — as evidence only.
    await employer.getByRole("button", { name: "Submit Application" }).click();
    await expect(employer.getByText("Thank you for applying!")).toBeVisible();
    expect(await employer.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(1);
    await expect(page.getByTestId("wj-evidence")).toContainText("confirmation number GH-12345", { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Application submitted" })).toHaveCount(0);

    // Only the candidate's answer marks it submitted.
    await page.getByRole("button", { name: "Yes, application submitted" }).click();
    await expect(page.getByRole("heading", { name: "Application submitted" })).toBeVisible();
    await expect(page.getByText(/Confirmation: GH-12345/)).toBeVisible();
    await page.getByRole("link", { name: "View in Applications" }).click();
    await expect(page.getByText("Confirmed by you after applying with Wonder", { exact: false }).first()).toBeVisible();

    // SEC-006/007: no candidate value in the audit trail.
    const json = await sessionJson(page);
    const audit = JSON.stringify(JSON.parse(json.split("\n")[0]).session.audit);
    for (const v of ["Alex", "alex.morgan@example.com", "90000", "identity platform with the team"]) expect(audit).not.toContain(v);
  });

  test("GJ2 / APPLY-045…047: sign in on the employer's site, fill around a verification widget, password never reaches WonderWorks", async ({ page, context, portal }) => {
    portal.set("mock-login.html");
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await expect(page.getByText("Sign in on the employer's site").first()).toBeVisible({ timeout: 20_000 });
    await expect(panel(employer).getByText("You're not signed in to this portal.")).toBeVisible();
    // The candidate signs in themselves.
    await employer.locator("#u").fill("alex.morgan@example.com");
    await employer.locator("#p").fill("hunter2-secret-pw");
    await employer.locator("#signin").click();
    // A verification widget beside the form doesn't stop filling (WJ-257): the helper fills around it and
    // leaves the challenge and the employer's button to the candidate.
    await panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ }).click({ timeout: 20_000 });
    await expect(panel(employer).getByText("Complete the page's verification, then press the employer's button yourself.")).toBeVisible({ timeout: 15_000 });
    await expect(employer.locator("#first_name")).toHaveValue("Alex", { timeout: 15_000 });
    const json = await sessionJson(page);
    expect(json).not.toContain("hunter2");
    expect(json).toContain("AUTH_COMPLETED");
  });

  test("GJ3 + GJ8 / APPLY-018/039: an unfamiliar form — generic reader, salary confirmed and remembered, a metric only the candidate knows, the right résumé field", async ({ page, context, portal }) => {
    portal.set("mock-generic.html");
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ }).click({ timeout: 20_000 });
    await expect(employer.locator("input[name=gn]")).toHaveValue("Alex", { timeout: 15_000 });
    await expect(employer.locator("input[name=contact_mail]")).toHaveValue("alex.morgan@example.com");
    await expect(employer.locator("input[name=base]")).toHaveValue("Bengaluru, India");
    // Consent is a declaration — never ticked for the candidate.
    await expect(employer.locator("input[name=consent]")).not.toBeChecked();

    // Salary: confirm-before-fill, remembered for next time.
    const salary = page.getByRole("textbox", { name: /Your answer to Expected salary/ });
    await salary.fill("₹60,00,000");
    await page.getByRole("listitem").filter({ has: salary }).getByRole("button", { name: "Use this" }).click();
    // Two fields could take the résumé — the candidate chooses.
    await page.getByRole("listitem").filter({ hasText: /^\d+\. CV/ }).getByRole("button", { name: "Put my résumé here" }).click();
    // A measurable result is asked for, not invented.
    await expect(page.getByText("Wonder needs one detail.")).toBeVisible();

    const fillMore = panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ });
    await expect(fillMore).toBeVisible({ timeout: 15_000 });
    await fillMore.click();
    await expect(employer.locator("input[name=exp_sal]")).toHaveValue("₹60,00,000", { timeout: 15_000 });
    // The file is attached after the text fields (the helper fetches it first), so wait for it rather than look once.
    await expect.poll(() => employer.locator("input[name=cv]").evaluate((el: HTMLInputElement) => el.files?.length ?? 0), { timeout: 15_000 }).toBe(1);
    expect(await employer.locator("input[name=cv2]").evaluate((el: HTMLInputElement) => el.files?.length ?? 0)).toBe(0);

    await page.goto("/app/career-dna");
    // Saved answers are folded under "Application answers" on the Career Profile.
    await page.getByText("Application answers", { exact: true }).first().click({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Application answers" })).toBeVisible();
    await expect(page.getByText("₹60,00,000")).toBeVisible();
  });

  test("GJ7 / APPLY-050: an unexpected destination pauses everything; the candidate stops", async ({ page, context }) => {
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await expect(panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ })).toBeVisible({ timeout: 20_000 });
    await employer.getByRole("link", { name: "Continue on our partner site" }).click();
    await expect(employer).toHaveURL(/evil-redirect\.test/);
    await expect(panel(employer).getByText(/^Is this your application for /)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Wonder detected a new destination: https://evil-redirect.test")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("alert").getByRole("button", { name: "Stop" }).click();
    await expect(page.getByText("You stopped this application").first()).toBeVisible({ timeout: 15_000 });
  });

  test("WJ-236: Fill in the popup on a page the application didn't open offers that application, and reads nothing until Continue here", async ({ page, context }) => {
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await expect(panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ })).toBeVisible({ timeout: 20_000 });
    // The candidate follows a job board's link to another site, in a tab of their own.
    const other = await context.newPage();
    await other.goto("https://careers.redirected.test/apply");
    // The helper's own words (extension/content/autofill.js), WonderWorks since #387.
    await expect(panel(other).getByRole("button", { name: "Fill with WonderWorks" })).toBeVisible({ timeout: 15_000 });
    // The popup's "Fill the form on this tab", run against that tab.
    const id = new URL(context.serviceWorkers()[0].url()).host;
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${id}/popup/popup.html`);
    await popup.evaluate(async () => {
      // The popup page's own globals: Chrome's extension API and the popup script's fillTab.
      const g = globalThis as unknown as { chrome: { tabs: { query: (q: object) => Promise<unknown[]> } }; fillTab: (tab: unknown) => Promise<unknown> };
      const [tab] = await g.chrome.tabs.query({ url: "https://careers.redirected.test/*" });
      await g.fillTab(tab);
    });
    await popup.close();
    await expect(panel(other).getByText(/^Is this your application for /)).toBeVisible({ timeout: 20_000 });
    await expect(other.locator("input[name=gn]")).toHaveValue("");
    await panel(other).getByRole("button", { name: "Continue here" }).click();
    await panel(other).getByRole("button", { name: /^Fill \d+ fields?$/ }).click({ timeout: 20_000 });
    await expect(other.locator("input[name=gn]")).not.toHaveValue("", { timeout: 15_000 });
    await expect(other.locator("input[name=consent]")).not.toBeChecked();
  });

  test("WJ-239: Wonder fills, learns what the candidate types, presses Save and continue, and stops at Submit", async ({ page, context, portal }) => {
    portal.set("mock-workable.html");
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ }).click({ timeout: 20_000 });
    // The label's icon fallback ("SVGs not supported by this browser.") no longer hides "First name".
    await expect(employer.locator("#firstname")).toHaveValue("Alex", { timeout: 15_000 });
    await expect(panel(employer).getByText(/Answer the 2 highlighted questions/)).toBeVisible({ timeout: 15_000 });
    // The candidate answers the two questions on the form; Wonder learns them.
    await employer.locator("#notice").fill("60 days");
    await employer.locator("#notice").press("Tab");
    await employer.locator("#salary").fill("Current 45 LPA, expected 60 LPA");
    await employer.locator("#salary").press("Tab");
    // Every required question answered: Wonder presses the page's own "Save and continue" …
    await expect(employer.locator("#page2")).toBeVisible({ timeout: 15_000 });
    // … and stops where only a submit button is left (Submit applications is off by default).
    await expect(panel(employer).getByText(/Last step: answer the highlighted question, review the form, then press “Submit application” yourself/)).toBeVisible({ timeout: 15_000 });
    await expect(employer.locator("input[name=declare]")).not.toBeChecked();
    expect(await employer.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(0);
    const json = await sessionJson(page);
    expect(json).toContain("STEP_ADVANCED");
    expect(json).toContain("What is your current and expected salary?");
    // Learned into the Career Profile's Application answers, for the next form.
    await page.goto("/app/career-dna");
    await page.getByText("Application answers", { exact: true }).first().click({ timeout: 20_000 });
    await expect(page.getByText("60 days")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Current 45 LPA, expected 60 LPA")).toBeVisible();
  });

  test("WJ-910: with Fill forms on its default (Automatic), the helper fills the form by itself and presses nothing", async ({ page, context }) => {
    await openApply(page, "automatic");
    const employer = await startWithHelper(page, context);
    await expect(employer.locator("#first_name")).toHaveValue("Alex", { timeout: 20_000 });
    await expect(employer.locator("#email")).toHaveValue("alex.morgan@example.com");
    // Sensitive questions stay the candidate's, and nothing is submitted.
    await expect(employer.locator("#gender")).toHaveValue("");
    expect(await employer.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(0);
  });

  test("APPLY-051: a payment request blocks the application", async ({ page, context, portal }) => {
    portal.set("mock-payment.html");
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await expect(panel(employer).getByText("Wonder found a payment request.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("Wonder found a payment request").first()).toBeVisible({ timeout: 15_000 });
    await expect(employer.locator("input[name=cc]")).toHaveValue("");
  });

  test("EXT-009 / GJ6: Stop in the helper panel stops field actions; WonderWorks offers to continue after a reload", async ({ page, context }) => {
    await openApply(page);
    const employer = await startWithHelper(page, context);
    await expect(panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ })).toBeVisible({ timeout: 20_000 });
    await panel(employer).getByRole("button", { name: "Stop" }).click();
    await expect(panel(employer).getByText("You stopped Wonder.")).toBeVisible();
    await expect(page.getByText("You stopped this application").first()).toBeVisible({ timeout: 15_000 });
    await expect(employer.locator("#first_name")).toHaveValue("");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Continue application" })).toBeVisible({ timeout: 20_000 });
  });

  test("APPLY-063 / APPLY-071 / GJ4: no form on the page → guided mode keeps the candidate moving", async ({ page, context, portal }) => {
    portal.set("mock-broken.html");
    await openApply(page);
    await startWithHelper(page, context);
    await expect(page.getByText("Wonder couldn't identify this application form yet").first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Fill the form with Wonder beside you" })).toBeVisible();
    await expect(page.getByTestId("wj-apply-url")).toHaveAttribute("title", /^https:\/\//);
  });
});

/* ---------------------------------------------------- web-only journeys */

const web = base;

web.describe("JobsApply in WonderWorks", () => {
  web.beforeEach(async ({}, info) => {
    info.skip(info.project.name !== "chromium" && info.project.name !== "Mobile Chrome", "Chromium-only sandbox");
  });

  web("APPLY-001/002: Easy Apply on a computer where a résumé exists, explained where it doesn't; Apply opens the listing on a phone", async ({ page }, info) => {
    // Neither job was posted on WonderWorks, so each applies on the employer's own site.
    await openApp(page, "/app/jobs/job_airbnb_pm");
    if (info.project.name === "Mobile Chrome") {
      // Phones and tablets don't fill the employer's form: Apply opens the listing itself, in a new tab.
      const apply = page.getByRole("link", { name: "Apply", exact: true });
      await expect(apply).toBeVisible({ timeout: 30_000 });
      await expect(apply).toHaveAttribute("target", "_blank");
      await expect(apply).toHaveAttribute("href", /^https?:\/\//);
      await expect(page.getByRole("link", { name: "Easy Apply" })).toHaveCount(0);
      return;
    }
    // Without any résumé, Easy Apply isn't offered at all; a customized résumé is the next step.
    await expect(page.getByRole("button", { name: "Generate Customized Resume" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "Easy Apply" })).toHaveCount(0);
    // With one, it is — and with no extension in this browser it says it needs one, and offers the listing itself instead.
    await page.goto("/app/jobs/job_microsoft_spm");
    await page.getByRole("button", { name: "Generate Customized Resume" }).click();
    await expect(page.getByRole("link", { name: "Easy Apply" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Easy Apply needs the WonderWorks browser extension.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("link", { name: /go to the job listing/ })).toHaveAttribute("target", "_blank");
    // A job a company posted on WonderWorks is applied to on WonderWorks itself: a button, and one tap sends
    // (owner, 2026-10-28). The sample posting isn't a company's open job on this server, so the press is refused
    // and says why; nothing is marked applied.
    // Which sample job that is comes from this account's own catalog, not a fixed id: a sample job's sources are a
    // seeded draw over the list of sources, so they move whenever a source is added (they left the Razorpay job).
    const hosted = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.endsWith(":wj.jobs"));
      const jobs = Object.values((key ? JSON.parse(localStorage.getItem(key)!).state?.jobs : null) ?? {}) as { id: string; company: string; sourceIds?: string[] }[];
      const job = jobs.find((j) => j.sourceIds?.includes("employers"));
      return job ? { id: job.id, company: job.company } : null;
    });
    expect(hosted, "the sample catalog holds a job from the WonderWorks employers source").not.toBeNull();
    await page.goto(`/app/jobs/${hosted!.id}`);
    await expect(page.getByText(`One tap sends your Career Profile, résumé and saved answers to ${hosted!.company}.`)).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Easy Apply", exact: true }).click();
    await expect(page.getByText("This position is no longer open.")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Easy Apply", exact: true })).toBeEnabled();
    await expect(page.getByText("Applied with Easy Apply")).toHaveCount(0);
  });

  web("GJ5 / APPLY-006: an application already submitted is flagged before anything starts", async ({ page }) => {
    await openApp(page, "/app/jobs/job_google_pm/apply");
    await expect(page.getByRole("heading", { name: "Wonder found an existing application for this opportunity" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("link", { name: "View application" })).toHaveAttribute("href", "/app/applications/app_google");
  });

  web("GJ4 / APPLY-072…077: guided mode — copy, download, open, then the candidate confirms", async ({ page }, info) => {
    await openApp(page, APPLY);
    if (info.project.name === "Mobile Chrome") {
      // A phone applies the traditional way: one Start, then everything to copy.
      await expect(page.getByRole("heading", { name: /^Apply on .+ site$/ })).toBeVisible({ timeout: 30_000 });
      await page.getByRole("button", { name: "Start", exact: true }).click();
    } else {
      await expect(page.getByRole("heading", { name: "How would you like to apply?" })).toBeVisible({ timeout: 30_000 });
      // How you apply is set once in Automation; this job changes it here (WJ-272).
      await page.getByRole("button", { name: "Change for this job" }).click();
      await page.getByRole("radio", { name: /Guide me/ }).click();
      await page.getByRole("button", { name: "Start application" }).click();
    }
    await expect(page.getByRole("heading", { name: "Fill the form with Wonder beside you" })).toBeVisible({ timeout: 20_000 });
    // Only the first step is open; the rest open as the candidate reaches them.
    await page.getByText("Your details", { exact: true }).click();
    await expect(page.getByText("+91 90000 00000")).toBeVisible();
    await expect(page.getByTestId("wj-apply-url")).toHaveAttribute("title", /^https:\/\//);
    if (info.project.name === "chromium") {
      await page.getByText("Attach your documents", { exact: true }).click();
      const [resume] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).first().click()]);
      expect(resume.suggestedFilename()).toMatch(/Resume.*\.docx$/);
      await page.getByText("Options", { exact: true }).click();
      const [zip] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download Application Pack" }).first().click()]);
      expect(zip.suggestedFilename()).toMatch(/^Application_Pack_.*\.zip$/);
    }
    await page.getByRole("button", { name: "Yes, application submitted" }).click();
    await expect(page.getByRole("heading", { name: "Application submitted" })).toBeVisible({ timeout: 15_000 });
    await page.goto("/app/applications/apply");
    await expect(page.getByRole("heading", { name: "Recently submitted" })).toBeVisible({ timeout: 20_000 });
  });

  web("UI-003/005/007/008: the Apply page on a phone — no horizontal scroll, nothing about filling for you", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page, APPLY);
    await expect(page.getByRole("heading", { name: /^Apply on .+ site$/ })).toBeVisible({ timeout: 30_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await expect(page.getByRole("heading", { name: "How would you like to apply?" })).toHaveCount(0);
    await expect(page.getByText(/browser helper|Fill for me/i)).toHaveCount(0);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Fill the form with Wonder beside you" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/^What Wonder did/)).toHaveCount(0);
    for (const gone of ["Options", "Continue application"]) await expect(page.getByText(gone, { exact: true })).toHaveCount(0);
  });

  web("admin: JobsApply operations shows adapters, domain policies and counts only", async ({ page }, info) => {
    info.skip(info.project.name !== "chromium", "desktop admin");
    await page.goto("/platform/jobs-apply");
    await expect(page.getByRole("heading", { name: "WonderWorks helper", exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("cell", { name: /Greenhouse/ }).first()).toBeVisible();
    await expect(page.getByText("Candidate controlled").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Domain policies" })).toBeVisible();
  });
});

/* ------------------------------------------------ adapter contract (§148) */

type Contract = { fixture: string; provider: string; filled: [string, string][]; file: string; untouched: string[]; answer?: (p: Page) => Promise<void>; afterFirstFill?: (p: Page) => Promise<void>; secondFile?: string; submit: string; confirmation: string };

const CONTRACTS: Contract[] = [
  { fixture: "mock-greenhouse.html", provider: "Greenhouse", filled: [["#first_name", "Alex"], ["#last_name", "Morgan"], ["#email", "alex.morgan@example.com"]], file: "#resume", untouched: ["#wa", "#gender"], answer: (p) => p.locator("#wa").selectOption("1").then(() => undefined), submit: "Submit Application", confirmation: "GH-12345" },
  { fixture: "mock-lever.html", provider: "Lever", filled: [["input[name=name]", "Alex Morgan"], ["input[name=email]", "alex.morgan@example.com"], ["input[name=org]", "Northwind Payments (sample)"], ["input[name='urls[LinkedIn]']", "https://www.linkedin.com/in/example-alex-morgan"]], file: "input[name=resume]", untouched: [], answer: (p) => p.locator("input[name='cards[sponsor]'][value=no]").check(), submit: "Submit application", confirmation: "LV-777001" },
  { fixture: "mock-ashby.html", provider: "Ashby", filled: [["#_systemfield_name", "Alex Morgan"], ["#_systemfield_email", "alex.morgan@example.com"]], file: "#_systemfield_resume", untouched: ["#q_disability"], submit: "Submit Application", confirmation: "AB-55120" },
  {
    fixture: "mock-workday.html",
    provider: "Workday",
    filled: [["#legalNameSection_firstName", "Alex"], ["#legalNameSection_lastName", "Morgan"], ["#email", "alex.morgan@example.com"], ["#phone-number", "+91 90000 00000"]],
    file: "",
    untouched: [],
    // Multi-step: Wonder presses the page's own Next (WJ-239), reads step 2 and fills the résumé there.
    afterFirstFill: async (p) => expect(p.locator("#progress")).toHaveText(/Step 2 of 2/, { timeout: 15_000 }),
    secondFile: "#resumeUpload",
    answer: (p) => p.locator("#auth").fill("Yes"),
    submit: "Submit",
    confirmation: "WD-REQ-4410",
  },
];

test.describe("Adapter contract ADAPTER-001…010", () => {
  test.describe.configure({ timeout: 120_000 });
  for (const c of CONTRACTS) {
    test(`${c.provider}: detect, inspect, map, fill, upload, intervention, navigation, submission detection`, async ({ page, context, portal }) => {
      portal.set(c.fixture);
      await openApply(page);
      const employer = await startWithHelper(page, context);
      // ADAPTER-001/002/003: detected and read — the adapter names itself in the audit.
      await panel(employer).getByRole("button", { name: /^Fill \d+ fields?$/ }).click({ timeout: 20_000 });
      // ADAPTER-004/005: mapped and filled from the candidate's own profile (a page Wonder moves on from is checked in the audit instead).
      if (!c.afterFirstFill) for (const [sel, v] of c.filled) await expect(employer.locator(sel)).toHaveValue(v, { timeout: 15_000 });
      // ADAPTER-006: the résumé is attached.
      if (c.secondFile) expect(await employer.locator(c.secondFile).evaluate((el: HTMLInputElement) => el.files?.length ?? 0)).toBe(0);
      if (c.file) await expect.poll(() => employer.locator(c.file).evaluate((el: HTMLInputElement) => el.files?.length ?? 0)).toBe(1);
      // ADAPTER-007: sensitive questions are left for the candidate.
      for (const sel of c.untouched) await expect(employer.locator(sel)).toHaveValue("");
      if (c.fixture === "mock-lever.html") await expect(employer.locator("input[name='cards[sponsor]']:checked")).toHaveCount(0);
      // ADAPTER-008: navigation to the next step is read and filled.
      if (c.afterFirstFill) {
        await c.afterFirstFill(employer);
        await expect.poll(() => employer.locator(c.secondFile!).evaluate((el: HTMLInputElement) => el.files?.length ?? 0), { timeout: 15_000 }).toBe(1);
      }
      expect(await employer.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(0);
      // The candidate answers what only they can, on the form.
      await c.answer?.(employer);
      // ADAPTER-010: the candidate submits; the confirmation is detected as evidence.
      await employer.getByRole("button", { name: c.submit, exact: true }).click();
      await expect(page.getByTestId("wj-evidence")).toContainText(c.confirmation, { timeout: 20_000 });
      const json = await sessionJson(page);
      expect(json).toContain(`${c.provider} form`);
    });
  }
});
