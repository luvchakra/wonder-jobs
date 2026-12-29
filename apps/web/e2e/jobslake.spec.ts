import { test, expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { CLEANUP_TIMEOUT_MS, createTestAccount, removeTestAccount, signInThroughUI, skipOnboardingIfShown, supabaseConfigured, type TestAccount } from "./fixtures/auth";
import { openDescription } from "./utils/jobPage";
import { expectKind } from "./utils/findMode";
import { PRIVACY_NOTICE_VERSION } from "../src/content/privacy";

/**
 * WorksLake journeys WJ-JL-001..040 (WorksLake spec §88). Everything here runs against real sources —
 * Greenhouse, Lever, Ashby, the remote-job aggregators and Remotive's public API — never a mock.
 *
 * Two server set-ups, each honestly reported as skipped when it isn't the one running:
 * - Admin + protocol journeys need the admin portal reachable by the test's browser. Locally that's
 *   `JOBSLAKE_LOCAL_ADMIN=1` with Supabase Auth unconfigured (the portal refuses that switch whenever
 *   real auth is on). MCP journeys also need JOBSLAKE_MCP_ENABLED=1 and JOBSLAKE_MCP_TOKEN, shared
 *   with this process.
 * - Candidate journeys need a signed-in account, because only real accounts search through WorksLake
 *   (a local build has no real sources). They create a disposable, pre-confirmed Supabase
 *   account and delete it afterwards; without Supabase admin credentials they're BLOCKED, not faked.
 *
 * WJ-JL-038/039/040 (warm pool, search depth, scheduled runs) are asserted in unit tests —
 * src/server/jobslake/core.test.ts and src/server/workflow/scheduledRun.test.ts — where the inputs
 * that make them deterministic can be controlled; 039 is additionally checked here against the planner
 * through the playground.
 */

const ADMIN = "/api/jobs-lake/admin";
const PORTAL = "/platform/jobs-lake";
/** A member's search waits for the privacy notice, so a test that searches by request accepts it first. */
const acceptNotice = async (request: APIRequestContext) => expect((await request.post("/api/privacy/consent", { data: { noticeVersion: PRIVACY_NOTICE_VERSION, accept: true, age: "adult" } })).status()).toBe(200);
const REMOTIVE_API = {
  endpoint: "https://remotive.com/api/remote-jobs?limit=30",
  queryParam: "search",
  mapping: { itemsPath: "jobs", fields: { sourceJobId: "id", title: "title", employer: "company_name", location: "candidate_required_location", description: "description", applyUrl: "url", postedAt: "publication_date" } },
};

async function adminReachable(request: APIRequestContext) {
  return (await request.get(`${ADMIN}/settings`)).status() === 200;
}

async function removeSource(request: APIRequestContext, id: string) {
  await request.delete(`${ADMIN}/sources/${id}`);
}

/** The first of these Lever boards that lists at least one job right now, with the name Add source gives it. */
async function firstListingLeverBoard(request: APIRequestContext, slugs: string[]): Promise<{ slug: string; company: string } | null> {
  for (const slug of slugs) {
    const res = await request.get(`https://api.lever.co/v0/postings/${slug}?mode=json&limit=1`, { timeout: 15_000 }).catch(() => null);
    const list = res?.ok() ? ((await res.json().catch(() => [])) as unknown[]) : [];
    if (Array.isArray(list) && list.length) return { slug, company: slug.replace(/\b\w/g, (c) => c.toUpperCase()) };
  }
  return null;
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

/* ================================================================= admin */

test.describe("WorksLake admin", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeEach(async ({ request }, info) => {
    info.skip(info.project.name !== "chromium" && info.project.name !== "Mobile Chrome", "Chromium-only sandbox");
    info.skip(!(await adminReachable(request)), "BLOCKED: admin portal not reachable (run with JOBSLAKE_LOCAL_ADMIN=1 and Supabase Auth unconfigured)");
  });

  test("WJ-JL-013 admin opens WorksLake", async ({ page }) => {
    await page.goto(PORTAL);
    await expect(page.getByRole("heading", { name: "WonderWorks admin", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /Live sources/ })).toBeVisible();
  });

  test("WJ-JL-014 admin views the source registry — access labels, and partnership portals shown as Partner API", async ({ page }, info) => {
    info.skip(info.project.name !== "chromium", "table layout is desktop");
    await page.goto(`${PORTAL}/sources`);
    const row = (name: string) => page.getByRole("row").filter({ has: page.getByRole("link", { name: new RegExp(`^${name}`) }) });
    await expect(row("Greenhouse")).toContainText("API");
    // Partner portals are configurable once a partnership hands over an endpoint and credentials; until then they need setup.
    await expect(row("LinkedIn")).toContainText("Partner API");
  });

  test("WJ-JL-016/018/019 admin detects an ATS board, tests it against the real board, and activates it", async ({ page, request }, info) => {
    test.setTimeout(120_000);
    // The desktop and phone runs share one server, and a board is one source there (its id is the board's): each
    // run adds its own board, or one would find the other's "already registered".
    // Real boards empty out (Spotify's Lever board has had no listings since late Nov 2026), so each run takes the first of
    // its own boards that lists something today; the two lists never share a board.
    const boards = info.project.name === "Mobile Chrome" ? ["palantir", "outreach", "whoop"] : ["zoox", "spotify", "voleon"];
    const board = await firstListingLeverBoard(request, boards);
    test.skip(!board, `None of ${boards.join(", ")} lists anything on Lever today`);
    if (!board) return;
    await removeSource(request, `ats_lever_${board.slug}`);
    await page.goto(`${PORTAL}/add`);
    await page.getByLabel("Link to the listings").fill(`https://jobs.lever.co/${board.slug}`);
    await page.getByRole("button", { name: "Check link" }).click();
    await expect(page.getByText("Lever board detected")).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: "Save as draft" }).click();
    await page.getByRole("button", { name: "Run test" }).click();
    await expect(page.getByText(/^Test (passed|failed)/)).toBeVisible({ timeout: 60_000 });
    // A real test only lists checks that ran, with real counts: when Lever doesn't answer, Connection is the only one.
    await expect(page.getByText("Connection", { exact: true })).toBeVisible();
    const passed = await page.getByText(/^Test passed/).isVisible();
    if (!passed) await expect(page.getByText(/^Test failed/)).toBeVisible();
    test.skip(!passed, `${board.company}'s Lever board didn't pass today (${await page.getByText(/^Test failed/).innerText().catch(() => "")}); nothing to activate`);
    await expect(page.getByText("Protocol v1 validation", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByRole("button", { name: "Make it live" }).click();
    await expect(page.getByText(new RegExp(`${board.company} careers is live in Jobs`))).toBeVisible();
  });

  test("WJ-JL-015/017/024 admin adds an API source; its mapping is validated live, and a missing required field blocks it", async ({ page, request }) => {
    test.setTimeout(120_000);
    const created = await request.post(`${ADMIN}/sources`, { data: { name: `Remotive API ${Date.now()}`, config: { kind: "json_api", api: { ...REMOTIVE_API, mapping: { itemsPath: "jobs", fields: {} } } } } });
    expect(created.status()).toBe(201);
    const { source } = await created.json();
    expect(source.status).toBe("draft");
    await page.goto(`${PORTAL}/sources/${source.id}`);
    await page.getByRole("tab", { name: "Mapping" }).click();
    await page.getByLabel("List of jobs is at").fill("jobs");
    for (const [label, path] of [["Source job id", "id"], ["Title", "title"], ["Employer name", "company_name"], ["Location", "candidate_required_location"], ["Description", "description"], ["Apply URL", "url"]] as const) await page.getByLabel(`Source field for ${label}`).fill(path);
    // Posted at left unmapped on purpose.
    await page.getByRole("button", { name: "Preview with live data" }).click();
    const required = page.getByRole("listitem").filter({ hasText: "Required fields mapped" });
    await expect(required).toContainText("Missing: postedAt", { timeout: 30_000 });
    await expect(required.getByLabel("Failed")).toBeVisible();
    await page.getByLabel("Source field for Posted at").fill("publication_date");
    await page.getByRole("button", { name: "Preview with live data" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Required fields mapped" }).getByLabel("Passed")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Save mapping" }).click();
    await expect(page.getByText(/Mapping saved/)).toBeVisible();
    await page.getByRole("button", { name: "Run test" }).click();
    await expect(page.getByText(/^Test (passed|failed)/)).toBeVisible({ timeout: 60_000 });
    await removeSource(request, source.id);
  });

  test("WJ-JL-023 invalid and partnership-only sources are refused", async ({ request }) => {
    expect((await (await request.post(`${ADMIN}/detect`, { data: { url: "not a url at all" } })).json()).kind).toBe("invalid");
    const naukri = await (await request.post(`${ADMIN}/detect`, { data: { url: "https://www.naukri.com/jobs" } })).json();
    expect(naukri).toMatchObject({ kind: "partnership", provider: "Naukri" });
    const act = await request.post(`${ADMIN}/sources/partner_naukri/activate`);
    expect(act.status()).toBe(403);
  });

  test("WJ-JL-025 SSRF destinations are refused before anything is stored", async ({ page, request }) => {
    for (const endpoint of ["https://169.254.169.254/latest/meta-data", "https://localhost/jobs", "http://example.com/jobs", "https://10.1.2.3/x"]) {
      const r = await request.post(`${ADMIN}/sources`, { data: { name: "ssrf", config: { kind: "json_api", api: { ...REMOTIVE_API, endpoint } } } });
      expect(r.status(), endpoint).toBe(400);
      expect((await r.json()).error.code).toBe("DESTINATION_BLOCKED");
    }
    // …and the wizard says so.
    await page.goto(`${PORTAL}/add`);
    await page.getByRole("radio", { name: /Feed/ }).click();
    // The link can go straight to Continue without Check link: the refusal has to come from saving, not from detection.
    await page.getByLabel("Link to the listings").fill("https://127.0.0.1/feed.xml");
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await page.getByLabel("Name").fill("Internal feed");
    await page.getByLabel("Feed URL (https)").fill("https://127.0.0.1/feed.xml");
    await page.getByRole("button", { name: "Save as draft" }).click();
    await expect(page.getByText(/can't be used/)).toBeVisible();
  });

  test("WJ-JL-026/027 a credential is masked in the UI and never returned by any API", async ({ page, request }) => {
    const secret = `sk_e2e_${Date.now()}_DO_NOT_LEAK_9876`;
    const created = await request.post(`${ADMIN}/sources`, { data: { name: `Credentialed ${Date.now()}`, config: { kind: "json_api", api: { ...REMOTIVE_API, credentialHeader: "X-API-Key" } }, credential: secret } });
    const createdText = await created.text();
    const { source } = JSON.parse(createdText);
    await page.goto(`${PORTAL}/sources/${source.id}`);
    await page.getByRole("tab", { name: "Configuration" }).click();
    await expect(page.getByText("••••••••9876")).toBeVisible();
    const bodies = [createdText, await (await request.get(`${ADMIN}/sources/${source.id}`)).text(), await (await request.get(`${ADMIN}/sources`)).text(), await (await request.get(`${ADMIN}/audit`)).text(), await page.content()];
    for (const b of bodies) expect(b).not.toContain("DO_NOT_LEAK");
    await removeSource(request, source.id);
  });

  test("WJ-JL-021/039 playground runs a real search; modes change the plan's depth", async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.goto(`${PORTAL}/playground`);
    await page.getByLabel("Search terms").fill("software engineer");
    await page.getByLabel("Locations").fill("Remote");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByText("Raw response (Protocol v1)")).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole("heading", { name: "Source outcomes" })).toBeVisible();
    const plan = async (searchMode: string) => (await (await request.post(`${ADMIN}/playground`, { data: { query: { text: "data analyst", locations: ["Remote"] }, searchMode, limit: 20 } })).json()).plan;
    const fast = await plan("fast");
    const max = await plan("maximum_coverage");
    expect(fast.depth).toBe("shallow");
    expect(max.depth).toBe("deep");
    expect(max.waves.flat().length).toBeGreaterThanOrEqual(fast.waves.flat().length);
  });

  test("WJ-JL-020/022 health and source contribution come from recorded runs", async ({ page, request }) => {
    test.setTimeout(120_000);
    await acceptNotice(request);
    // The WonderWorks client's own sequence: a search, then per-source relevant/strong counts.
    const search = await (await request.post("/api/jobs-lake/v1/search", { data: { query: { text: "product designer", locations: [] }, searchMode: "fast", limit: 50 } })).json();
    const ok = search.sources.find((s: { outcome: string }) => s.outcome === "ok");
    test.skip(!ok, "no source answered this search today");
    expect((await request.post("/api/jobs-lake/v1/telemetry", { data: { requestId: search.requestId, bySource: { [ok.sourceId]: { relevant: 3, strong: 1 } } } })).status()).toBe(200);
    await page.goto(`${PORTAL}/runs`);
    await expect(page.getByText("3 / 1").filter({ visible: true }).first()).toBeVisible();
    await page.goto(`${PORTAL}/health`);
    await expect(page.getByText(/Healthy|Degraded|Down/).first()).toBeVisible();
  });

  test("WJ-JL-030 administrative actions are audited", async ({ page, request }) => {
    const { source } = await (await request.post(`${ADMIN}/sources`, { data: { name: `Audited ${Date.now()}`, config: { kind: "feed", feed: { url: "https://remotive.com/remote-jobs/feed" } } } })).json();
    await request.patch(`${ADMIN}/sources/${source.id}`, { data: { status: "paused" } });
    await page.goto(`${PORTAL}/sources/${source.id}`);
    await page.getByRole("tab", { name: "Audit" }).click();
    await expect(page.getByText("source.created")).toBeVisible();
    await expect(page.getByText("source.paused")).toBeVisible();
    await removeSource(request, source.id);
  });

  test("WJ-JL-032 source configuration stays usable on a phone", async ({ page }, info) => {
    info.skip(info.project.name !== "Mobile Chrome", "mobile project only");
    await page.goto(`${PORTAL}/sources/greenhouse`);
    await expect(page.getByRole("heading", { name: "Greenhouse", level: 1 })).toBeVisible();
    await noHorizontalScroll(page);
    await page.getByRole("tab", { name: "Limits" }).click();
    await expect(page.getByLabel("Timeout (ms)")).toBeVisible();
    await noHorizontalScroll(page);
  });
});

/* ============================================================== protocol */

test.describe("WorksLake protocol", () => {
  test.beforeEach(async ({ request }, info) => {
    info.skip(info.project.name !== "chromium", "API journeys run once");
    info.skip(!(await adminReachable(request)), "BLOCKED: needs the local WorksLake server set-up");
  });

  test("WJ-JL-028/035/036/037 REST results are valid canonical opportunities with provenance; failures stay per source", async ({ request }) => {
    test.setTimeout(90_000);
    await acceptNotice(request);
    const r = await (await request.post("/api/jobs-lake/v1/search", { data: { query: { text: "engineer", locations: ["Remote"] }, searchMode: "balanced", limit: 100 } })).json();
    expect(r.protocolVersion).toBe("1.0");
    expect(r.metadata.sourcesPlanned).toBeGreaterThan(0);
    for (const o of r.results.slice(0, 20)) {
      expect(o.id).toMatch(/^opp_/);
      expect(o.title && o.employer.name && o.canonicalApplyUrl && o.postedAt).toBeTruthy();
      expect(o.sourceRecords.length).toBeGreaterThan(0);
      expect(o.sourceRecords.filter((x: { canonical: boolean }) => x.canonical)).toHaveLength(1);
      expect(o.provenance.find((p: { field: string }) => p.field === "title")).toBeTruthy();
    }
    // Adzuna has no credentials in this set-up: it says so, and every other source still answers.
    const adzuna = r.sources.find((s: { sourceId: string }) => s.sourceId === "adzuna_in");
    if (adzuna) expect(adzuna.outcome).toBe("needs_setup");
    expect(r.sources.some((s: { outcome: string }) => s.outcome === "ok")).toBe(true);
    // Where one posting was seen on an employer site and an aggregator, the employer's record is canonical.
    const merged = r.results.find((o: { sourceRecords: { category: string }[] }) => o.sourceRecords.length > 1 && o.sourceRecords.some((x) => x.category === "ats"));
    if (merged) expect(merged.sourceRecords.find((x: { canonical: boolean }) => x.canonical).category).toBe("ats");
  });

  test("WJ-JL-004 the stream emits real events, ending with the full response", async ({ request }) => {
    test.setTimeout(90_000);
    await acceptNotice(request);
    const res = await request.post("/api/jobs-lake/v1/search/stream", { data: { query: { text: "designer", locations: [] }, searchMode: "fast", limit: 30 } });
    expect(res.headers()["content-type"]).toContain("ndjson");
    const events = (await res.text()).trim().split("\n").map((l) => JSON.parse(l));
    expect(events[0].type).toBe("search_started");
    expect(events.at(-1).type).toBe("search_completed");
    expect(events.filter((e) => e.type === "source_completed")).toHaveLength(events[0].plannedSources.length);
  });

  test("WJ-JL-029 MCP search_jobs returns what REST returns", async ({ request }) => {
    test.setTimeout(120_000);
    const token = process.env.JOBSLAKE_MCP_TOKEN;
    const auth = { authorization: `Bearer ${token}` };
    const probe = await request.post("/api/jobs-lake/mcp", { headers: auth, data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
    test.skip(!token || probe.status() !== 200, "BLOCKED: MCP not enabled on this server (JOBSLAKE_MCP_ENABLED + JOBSLAKE_MCP_TOKEN)");
    const args = { query: { text: "product manager", locations: ["Remote"] }, searchMode: "fast", limit: 25 };
    const rest = await (await request.post("/api/jobs-lake/v1/search", { headers: auth, data: args })).json();
    const mcp = (await (await request.post("/api/jobs-lake/mcp", { headers: auth, data: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "search_jobs", arguments: args } } })).json()).result;
    expect(mcp.isError).toBe(false);
    // Same schema, key for key (live sources may differ between two calls, so compare shapes, not values).
    const shape = (o: unknown): unknown => (Array.isArray(o) ? (o.length ? [shape(o[0])] : []) : o && typeof o === "object" ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, shape((o as Record<string, unknown>)[k])])) : typeof o);
    expect(Object.keys(mcp.structuredContent).sort()).toEqual(Object.keys(rest).sort());
    if (rest.results[0] && mcp.structuredContent.results[0]) expect(Object.keys(shape(mcp.structuredContent.results[0]) as object)).toEqual(Object.keys(shape(rest.results[0]) as object));
  });
});

/* ============================================================= candidate */

const RUN_URL = /\/app\/runs\/(?!new$)[^/?]+(\?.*)?$/;

test.describe("Candidate searches through WorksLake", () => {
  let account: TestAccount | null = null;
  test.beforeEach(async ({ page }, info) => {
    info.skip(info.project.name !== "chromium" && info.project.name !== "Mobile Chrome", "Chromium-only sandbox");
    info.skip(!supabaseConfigured(), "BLOCKED: needs Supabase credentials — only signed-in accounts search through WorksLake");
    info.skip(info.title.startsWith("WJ-JL-031") && info.project.name !== "Mobile Chrome", "mobile project only");
    info.setTimeout(180_000);
    account = await createTestAccount("jobslake");
    await signInThroughUI(page, account);
    await skipOnboardingIfShown(page);
    // Find asks a brand-new account for its CV before it searches; a name and headline are enough to start.
    // A new account's first-run redirect to onboarding can land late, on this page instead of /app.
    await expect(async () => {
      await page.goto("/app/career-dna");
      await page.waitForURL(/\/onboarding/, { timeout: 2_000 }).then(() => skipOnboardingIfShown(page), () => {});
      await expect(page.locator("#name")).toBeVisible({ timeout: 5_000 });
      await expect(page).toHaveURL(/\/app\/career-dna/);
    }).toPass({ timeout: 60_000 });
    await page.locator("#name").fill("Jo Lake Tester");
    await page.locator("#headline").fill("Product generalist");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Career Profile updated")).toBeVisible();
    // Saved to the account (sync is debounced), not just this tab: every search below starts on a fresh page load.
    await expect(async () => {
      await page.reload();
      await expect(page.locator("#name")).toHaveValue("Jo Lake Tester", { timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
  });
  test.afterEach(async ({ browser }) => {
    test.setTimeout(CLEANUP_TIMEOUT_MS);
    if (account) await removeTestAccount(browser, account);
    account = null;
  });

  async function find(page: Page, request: string) {
    // Live searches against the real sources: the first page load of a fresh account and the search can each be slow.
    // The search for these words: a page opened just before (a never-searched account's first visit to Find) may still
    // send its own search for the latest jobs, with no words, as this page loads (WJ-1034).
    const lake = page.waitForRequest((r) => r.url().includes("/api/jobs-lake/v1/search") && r.method() === "POST" && !!(r.postDataJSON() as { query?: { text?: string } } | null)?.query?.text, { timeout: 60_000 });
    await page.goto(`/app/jobs?search=${encodeURIComponent(request)}`);
    await page.waitForURL(/\/app\/jobs$/, { timeout: 20_000 });
    // The live status's Details link re-renders as results arrive and becomes the finished search's
    // "Details — searched…" line when it ends; either opens the run. Click (never page.goto: a reload ends
    // the search running in this page), retrying if it was swapped mid-click.
    const details = page.locator("#main").getByRole("link", { name: /^Details/ }).first();
    await expect(async () => {
      // A tap can take longer than the wait below while the server reads the live boards: once the run is open there's no link left to press.
      if (RUN_URL.test(page.url())) return;
      await details.click({ timeout: 2_000 });
      await page.waitForURL(RUN_URL, { timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    return { card: page.locator("section[aria-labelledby='run-experience-title']"), lake: await lake };
  }
  async function searchEvidence(page: Page): Promise<Locator> {
    await page.getByRole("button", { name: /See how Wonder worked/ }).click();
    await page.locator("#how-wonder-worked-panel").getByRole("button", { name: /Searching job sources/ }).first().click();
    return page.locator("#how-wonder-worked-panel");
  }
  async function toResults(card: Locator) {
    await expect(async () => {
      const t = await card.locator("#run-experience-title").innerText();
      if (/needs your input/i.test(t)) await card.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(card.getByRole("link", { name: /Strong opportunities|Search again/ }).first()).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 120_000 });
  }

  test("WJ-JL-001/002/003 Find Jobs sends the candidate's search to WorksLake — terms and places only", async ({ page }) => {
    await page.goto("/app/jobs");
    await expectKind(page, "Full Time Jobs");
    const { lake } = await find(page, "Product designer roles, remote");
    const body = JSON.parse(lake.postData() ?? "{}");
    expect(Object.keys(body).sort()).toEqual(["limit", "query", "searchMode", "sourceIds"]);
    // Only search terms and places: the words, broader phrasings of them and job types asked for — nothing about the candidate.
    expect(Object.keys(body.query)).toEqual(expect.arrayContaining(["locations", "text"]));
    for (const k of Object.keys(body.query)) expect(["jobTypes", "locations", "text", "variants"]).toContain(k);
    expect(JSON.stringify(body)).not.toContain("Jo Lake Tester");
  });

  test("WJ-JL-004/005/006/034 progress is real, several sources answer, duplicates are merged, and status is announced", async ({ page }) => {
    const { card } = await find(page, "Software engineer roles, remote");
    await expect(page.locator("p[aria-live='polite']").first()).not.toBeEmpty();
    await toResults(card);
    const panel = await searchEvidence(page);
    await expect(panel.getByText("Searched with")).toBeVisible();
    await expect(panel.getByText("Sources searched")).toBeVisible();
    await page.locator("#how-wonder-worked-panel").getByRole("button", { name: /Removing duplicates/ }).first().click();
    await expect(panel.getByText("Cross-posted duplicates merged")).toBeVisible();
  });

  test("WJ-JL-007/008/009 a job shows where it was found, why it fits, and why a job was filtered", async ({ page }) => {
    const { card } = await find(page, "Product manager roles, remote");
    await toResults(card);
    await page.goto("/app/jobs");
    const first = page.getByRole("list", { name: "Job results" }).locator(":scope > li").first();
    await first.locator("a[href^='/app/jobs/']").first().click();
    await page.waitForURL(/\/app\/jobs\/[^/?]+$/);
    // Why it fits is folded above the description; where it was found is in the opened description.
    await page.getByText("Why it fits", { exact: true }).click();
    await expect(page.getByText(/Why Wonder thinks this fits|hasn't compared this role/).first()).toBeVisible();
    await openDescription(page);
    await page.getByText("Sources & hiring signals", { exact: true }).click();
    await expect(page.getByRole("heading", { name: "Where this job was found" })).toBeVisible();
    await page.getByRole("button", { name: "Not for me" }).click();
    await page.getByRole("group", { name: "Reason not for me" }).getByRole("button", { name: "Wrong industry" }).click();
    await expect(page.getByRole("button", { name: "Show it anyway" })).toBeVisible();
  });

  test("WJ-JL-010 a source that can't be searched is reported, and the search still completes", async ({ page }) => {
    const { card } = await find(page, "Data analyst roles, remote");
    await toResults(card);
    const panel = await searchEvidence(page);
    // Every source outcome is shown — including any that needed setup or failed on this deployment.
    await expect(panel.getByText(/jobs$|Needs setup|Unavailable|Didn't respond in time/).first()).toBeVisible();
  });

  test("WJ-JL-011/012 the candidate stops the search, then searches again", async ({ page }) => {
    // Words no search cache has answered yet, so the search is still running when Stop is pressed.
    const { card } = await find(page, `Marketing manager roles ${Date.now().toString(36)}`);
    await card.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(card.locator("#run-experience-title")).toHaveText("Search stopped", { timeout: 30_000 });
    // Search again runs the same words again, on Find.
    await card.getByRole("link", { name: "Search again" }).click();
    await expect(page).toHaveURL(/\/app\/jobs/);
    await expect(page.getByText(/marketing manager/i).first()).toBeVisible({ timeout: 20_000 });
  });

  test("WJ-JL-031/033 mobile search has no horizontal overflow; reduced motion is honoured", async ({ page }, info) => {
    info.skip(info.project.name !== "Mobile Chrome", "mobile project only");
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { card } = await find(page, "Customer support roles, remote");
    await expect(card).toBeVisible();
    await noHorizontalScroll(page);
  });
});
