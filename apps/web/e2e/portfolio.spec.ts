import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { CLEANUP_TIMEOUT_MS, createTestAccount, removeTestAccount, signInThroughUI, skipOnboardingIfShown, supabaseConfigured, type TestAccount } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";

/**
 * My portfolio (WJ-1120), from the owner's editor to a stranger's browser: the page is nobody's until Publish in the
 * preview, then a visitor with no account sees it, picture included, without what the owner kept back; another member
 * finds it from the owner's network profile and from a community they share; Unpublish closes the link.
 *
 * It runs on a local build without Supabase (each browser its own tenant), and against a deployment on real, disposable
 * wj-e2e-*@example.com accounts, where it also proves the portfolio tables are there (migration 0065) and that a page
 * survives the trip through the database unchanged (Publish refuses any page but the one previewed). The accounts and
 * the community are deleted at the end.
 */
const REAL = supabaseConfigured();
const LOCAL = !REAL && (!process.env.PLAYWRIGHT_BASE_URL || process.env.E2E_LEGACY_EMAIL === "1");
const token = `zq${randomBytes(3).toString("hex")}`;
const WORK = `Checkout redesign ${token}`;
const PRIVATE_NOTE = `Kept for connections ${token}`;

type Person = { ctx: BrowserContext; page: Page };

test.describe("My portfolio", () => {
  test.describe.configure({ timeout: 240_000 });
  const accounts: TestAccount[] = [];
  const contexts: BrowserContext[] = [];

  test.beforeEach(async ({}, info) => {
    info.skip(info.project.name !== "chromium", "Desktop Chromium");
    info.skip(!REAL && !LOCAL, "BLOCKED: needs Supabase admin credentials to create disposable accounts");
  });
  test.afterAll(async ({ browser }) => {
    test.setTimeout(CLEANUP_TIMEOUT_MS);
    for (const c of contexts) await c.close().catch(() => {});
    for (const a of accounts) await removeTestAccount(browser, a);
  });

  async function person(browser: Browser, name: string): Promise<Person> {
    const ctx = await browser.newContext();
    contexts.push(ctx);
    const page = await ctx.newPage();
    if (REAL) {
      const account = await createTestAccount(`pf-${name.toLowerCase()}`);
      accounts.push(account);
      await signInThroughUI(page, account);
      await skipOnboardingIfShown(page);
      await page.goto("/app/career-dna");
      await page.locator("#name").fill(`${name} Foliotest`);
      await page.locator("#headline").fill("Product Designer");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page.getByText("Career Profile updated")).toBeVisible();
      await page.goto("/app/network/profile");
    } else await openApp(page, "/app/network/profile");
    await page.getByRole("button", { name: "Update my network profile" }).click();
    await expect(page.getByText("Your network profile is updated")).toBeVisible({ timeout: 30_000 });
    return { ctx, page };
  }

  test("PORTFOLIO-001 nothing is public before Publish; then visitors and members see what they may, until it is unpublished", async ({ browser }) => {
    const [owner, member] = await Promise.all([person(browser, "Asha"), person(browser, "Ravi")]);
    const { page } = owner;

    // A picture and two entries: one for anyone, one the owner keeps for connections.
    const picture = await page.screenshot({ type: "jpeg" });
    const added = await page.request.post("/api/portfolio/media", { multipart: { file: { name: "work.jpg", mimeType: "image/jpeg", buffer: picture } } });
    expect(added.status(), await added.text()).toBe(200);
    // The Career Profile reaches the server a moment after it is saved in the browser; the address comes from its name.
    let draft = { slug: "", audience: {} };
    await expect.poll(async () => (draft = (await (await page.request.get("/api/portfolio")).json()).draft).slug, { timeout: 30_000 }).not.toBe("");
    const entry = { detail: "", url: "" };
    // Enough work to make the page longer than the space beside the editor: a new account's Career Profile is nearly empty.
    const more = Array.from({ length: 6 }, (_, i) => ({ ...entry, id: `w${i + 2}`, title: `Another project ${i + 2}`, detail: "What it was for, what I did, and what changed for the people who use it.", image: "" }));
    const saved = await page.request.put("/api/portfolio", {
      data: { draft: { ...draft, work: [{ ...entry, id: "w1", title: WORK, image: (await added.json()).id }, ...more], achievements: [{ ...entry, id: "a1", title: PRIVATE_NOTE, image: "" }], audience: { ...draft.audience, highlights: "connections" } } },
    });
    expect(saved.status(), await saved.text()).toBe(200);
    const address = `/p/${draft.slug}`;

    const visitor = await browser.newContext();
    contexts.push(visitor);
    const open = await visitor.newPage();
    expect((await open.goto(address))?.status()).toBe(404);

    // A first version, written on the owner's press; nothing is public yet.
    await page.goto("/app/network/portfolio");
    await page.getByRole("button", { name: "Create my portfolio" }).click();
    await expect(page.getByText("Your page is ready")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: "Write it again" })).toBeVisible();
    expect((await open.goto(address))?.status()).toBe(404);

    // The owner looks at it as a visitor would, and publishes from there. What was just written is still there.
    await page.goto("/app/network/portfolio");
    await expect(page.getByRole("button", { name: "Write it again" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Not published. Only you can see this.")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Preview", exact: true }).filter({ visible: true }).click();
    const preview = page.getByRole("dialog", { name: "Preview of your portfolio" });
    await expect(preview.getByText(WORK)).toBeVisible();
    await expect(preview.getByText(PRIVATE_NOTE)).toHaveCount(0);
    await preview.getByRole("button", { name: "Close preview" }).click();
    // The page beside the editor scrolls to its end.
    const pane = page.getByRole("region", { name: /Your page so far/ });
    await pane.hover();
    await page.mouse.wheel(0, 20_000);
    await expect.poll(() => pane.evaluate((e) => e.scrollTop > 100 && e.scrollTop + e.clientHeight >= e.scrollHeight - 2)).toBe(true);
    // The divider gives either side more room, by mouse or keyboard, and stays where it was put.
    const divider = page.getByRole("separator", { name: "Resize the settings and the page" });
    const width = async () => (await pane.boundingBox())!.width;
    const even = await width();
    const grip = (await divider.boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + 200);
    await page.mouse.down();
    await page.mouse.move(grip.x - 120, grip.y + 200, { steps: 6 });
    await page.mouse.up();
    await expect.poll(width).toBeGreaterThan(even + 80);
    const wide = await width();
    await page.reload();
    await expect(pane).toBeVisible({ timeout: 30_000 });
    expect(Math.abs((await width()) - wide)).toBeLessThan(4);
    await divider.press("End");
    await expect.poll(width).toBeLessThan(even);
    expect(await width()).toBeGreaterThanOrEqual(300);
    await divider.dblclick();
    await expect.poll(async () => Math.abs((await width()) - even)).toBeLessThan(4);
    // Publish has its own button, and says who will be able to open the page first.
    await page.getByRole("button", { name: "Publish", exact: true }).filter({ visible: true }).click();
    const ask = page.getByRole("dialog", { name: "Publish your portfolio?" });
    await expect(ask.getByText(`It goes live for anyone with the link at ${address}.`)).toBeVisible();
    expect((await open.goto(address))?.status()).toBe(404);
    await ask.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByText("Your portfolio is live")).toBeVisible({ timeout: 30_000 });

    // Someone with the link and no account.
    expect((await open.goto(address))?.status()).toBe(200);
    await expect(open.getByText(WORK)).toBeVisible();
    await expect(open.getByText(PRIVATE_NOTE)).toHaveCount(0);
    expect(await open.content()).not.toContain(PRIVATE_NOTE);
    // They can take it away on paper, and are asked to sign in before they say anything.
    for (const [as, name] of [["PDF, to print", /-portfolio\.pdf$/], ["Word document", /-portfolio\.docx$/]] as const) {
      await open.getByRole("button", { name: "Download" }).click();
      const file = open.waitForEvent("download");
      await open.getByRole("button", { name: as }).click();
      expect((await file).suggestedFilename()).toMatch(name);
    }
    // Without Supabase every browser counts as signed in.
    if (REAL) await expect(open.getByRole("link", { name: "Sign in to comment" })).toBeVisible();

    // A member likes it and comments; the visitor sees both, and the owner removes the comment.
    await member.page.goto(address);
    await member.page.getByRole("button", { name: /^Like/ }).click();
    await expect(member.page.getByRole("button", { name: /^Unlike, 1/ })).toBeVisible();
    await member.page.getByLabel("Your comment").fill(`Lovely work ${token}`);
    await member.page.getByRole("button", { name: "Post comment" }).click();
    await expect(member.page.getByRole("list").getByText(`Lovely work ${token}`)).toBeVisible();
    await open.reload();
    await expect(open.getByText(`Lovely work ${token}`)).toBeVisible();
    await page.goto(address);
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await page.getByRole("button", { name: "Remove for good?" }).click();
    await expect(page.getByText(`Lovely work ${token}`)).toHaveCount(0);

    const src = await open.locator(`img[src^="${address}/media/"]`).getAttribute("src");
    expect((await open.request.get(src!)).headers()["content-type"]).toBe("image/jpeg");

    // Another member: from the owner's network profile, and from a community they share.
    const { profile } = await (await page.request.get("/api/network/me")).json();
    await member.page.goto(`/app/network/${profile.publicId}`);
    await expect(member.page.getByRole("link", { name: "View portfolio" })).toHaveAttribute("href", address, { timeout: 30_000 });
    const made = await page.request.post("/api/network/communities", { data: { name: `Folio check ${token}`, about: "A test, deleted in a moment.", confirmed: true } });
    expect(made.status(), await made.text()).toBe(200);
    const community = `/api/network/communities/${(await made.json()).community.id}`;
    try {
      expect((await member.page.request.post(community, { data: { action: "join" } })).status()).toBe(200);
      const { members } = await (await member.page.request.get(`${community}/members`)).json();
      expect(members.map((m: { portfolio?: string }) => m.portfolio).filter(Boolean)).toEqual([draft.slug]);
    } finally {
      expect((await page.request.delete(community)).status()).toBe(200);
    }

    expect((await page.request.post("/api/portfolio", { data: { action: "unpublish" } })).status()).toBe(200);
    expect((await open.goto(address))?.status()).toBe(404);
  });

  test("PORTFOLIO-002 the ways in: the sidebar, Network's icons and You", async ({ browser }) => {
    const { page } = await person(browser, "Meera");
    await page.goto("/app/network");
    const links = page.locator('a[href="/app/network/portfolio"]').filter({ visible: true });
    // The sidebar's own and Network's icon.
    await expect.poll(() => links.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
    await page.goto("/app/you");
    await expect(page.getByRole("link", { name: /My portfolio/ }).filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  });
});
