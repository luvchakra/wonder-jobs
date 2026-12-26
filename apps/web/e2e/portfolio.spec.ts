import { test, expect, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { CLEANUP_TIMEOUT_MS, createTestAccount, removeTestAccount, signInThroughUI, skipOnboardingIfShown, supabaseConfigured, type TestAccount } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";
import { CATEGORIES, TEMPLATES } from "../src/domain/portfolio/templates";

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

  /*
   * Every template (owner, 2026-12-26: "create test cases for every template and test it thoroughly"): the editor's
   * picture and the preview scroll to their ends, a sidebar on its own too; every link in the menu goes where it says;
   * the buttons suit who is looking; and on a wide page and a phone nothing runs off, overlaps or leaves the page empty.
   */
  test.describe("every template", () => {
    let owner: Promise<Page> | undefined;
    const ready = (browser: Browser) =>
      (owner ??= (async () => {
        const { page } = await person(browser, "Asha");
        let draft = { slug: "", audience: {} };
        await expect.poll(async () => (draft = (await (await page.request.get("/api/portfolio")).json()).draft).slug, { timeout: 30_000 }).not.toBe("");
        const long = "Two of us rebuilt it with the shop owners who use it, one screen at a time, and kept what they asked for. ";
        const work = ["Checkout redesign", "Refund tracker", "Receipt printer kit"].map((title, n) => ({ id: `w${n}`, title, detail: long.repeat(n + 1), url: n ? "https://example.com/work" : "", image: "" }));
        // A new account's Career Profile holds only a name and a headline, so the page's sections are written here.
        const about = long.repeat(5).trim();
        const offers = ["Design reviews", "Checkout audits"].map((title, n) => ({ id: `o${n}`, title, detail: long.trim(), url: "", image: "" }));
        const saved = await page.request.put("/api/portfolio", { data: { draft: { ...draft, about, offers, tagline: "I make paying for things feel like nothing happened at all.", work, achievements: [{ id: "a1", title: "Raised checkout success by 32% across 1,200 merchants", detail: "", url: "", image: "" }] } } });
        expect(saved.status(), await saved.text()).toBe(200);
        // Short enough that a sidebar doesn't fit and has to scroll.
        await page.setViewportSize({ width: 1440, height: 640 });
        return page;
      })());

    const atEnd = (l: Locator) => l.evaluate((e) => e.scrollTop + e.clientHeight >= e.scrollHeight - 2);
    async function toEnd(page: Page, box: Locator) {
      const b = (await box.boundingBox())!;
      // Over the page's right side: a sidebar scrolls by itself.
      await page.mouse.move(b.x + b.width * 0.75, b.y + b.height / 2);
      await expect.poll(async () => (await page.mouse.wheel(0, 4000), atEnd(box)), { timeout: 15_000 }).toBe(true);
    }
    /** Presses everything in the page's own menu: each brings its section to the top, or as near as the page's end allows. */
    async function menuWorks(box: Locator, open?: () => Promise<void>) {
      const links = box.locator('nav[aria-label="On this page"] ul a');
      const hrefs = [...new Set(await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")!)))];
      expect(hrefs.length).toBeGreaterThan(3);
      for (const href of hrefs) {
        await open?.();
        await box.locator(`nav a[href="${href}"]`).filter({ visible: true }).click();
        await expect
          .poll(() => box.evaluate((e, id) => {
            const top = e.querySelector(id)!.getBoundingClientRect().top - e.getBoundingClientRect().top;
            return (top > -4 && top < 90) || (e.scrollTop + e.clientHeight >= e.scrollHeight - 2 && top > 0 && top < e.clientHeight);
          }, href), { message: href })
          .toBe(true);
      }
    }
    /** What's wrong with how the page is laid out at this width: words off the page or on top of something, and space left empty. */
    const faults = (box: Locator) =>
      box.evaluate((e) => {
        const art = e.querySelector("article")!;
        const page = art.getBoundingClientRect();
        const out: string[] = [];
        if (e.scrollWidth > e.clientWidth) out.push("scrolls sideways");
        type Box = { l: number; r: number; t: number; b: number; s: string; n: Node };
        const words: Box[] = [];
        const walk = document.createTreeWalker(art, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const el = n.parentElement!;
          // What sticks passes over the page on purpose; a heading kept for screen readers alone is clipped away.
          if (!n.textContent!.trim() || !el.checkVisibility() || el.closest('nav, [role="group"], textarea') || (el.tagName === "H2" && getComputedStyle(el).clipPath !== "none")) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) {
            const trim = Math.max(0, (r.height - parseFloat(getComputedStyle(el).fontSize) * 0.72) / 2);
            words.push({ l: r.left, r: r.right, t: r.top + trim, b: r.bottom - trim, s: n.textContent!.slice(0, 24), n });
          }
        }
        const pictures = [...art.querySelectorAll("img, svg")].filter((i) => i.checkVisibility() && !i.closest("a, button")).map((i) => {
          const [a, b] = [i.getBoundingClientRect(), i.parentElement!.getBoundingClientRect()];
          return { l: Math.max(a.left, b.left), r: Math.min(a.right, b.right), t: Math.max(a.top, b.top), b: Math.min(a.bottom, b.bottom) };
        });
        const meet = (a: Omit<Box, "s" | "n">, b: Omit<Box, "s" | "n">) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
        words.forEach((w, i) => {
          if (w.r > page.right + 1 || w.l < page.left - 1) out.push(`off the page: ${w.s}`);
          if (pictures.some((p) => meet(w, p))) out.push(`under a picture: ${w.s}`);
          for (const o of words.slice(i + 1)) if (o.n !== w.n && meet(w, o)) out.push(`${w.s} over ${o.s}`);
        });
        // Every section starts at the page's left (or its share of the row), and together they reach across it.
        const body = art.querySelector("section")!.parentElement!.getBoundingClientRect();
        let right = 0;
        for (const s of art.querySelectorAll<HTMLElement>("section[data-section]")) {
          const at = s.getBoundingClientRect();
          const inside = [...words.filter((w) => s.contains(w.n)), ...pictures.filter((p) => p.t >= at.top && p.b <= at.bottom && p.l >= at.left - 1 && p.r <= at.right + 1)];
          if (Math.min(...inside.map((w) => w.l)) - at.left > Math.max(24, body.width * 0.12)) out.push(`${s.dataset.section} starts far to the right`);
          right = Math.max(right, ...inside.map((w) => w.r));
        }
        if ((right - body.left) / body.width < 0.85) out.push(`the right ${Math.round(100 - ((right - body.left) / body.width) * 100)}% of the page is empty`);
        return [...new Set(out)].slice(0, 6);
      });

    for (const t of TEMPLATES) {
      test(`PORTFOLIO-T ${t.name}: scrolls, links, buttons and space`, async ({ browser }) => {
        const page = await ready(browser);
        await page.goto("/app/network/portfolio");
        const pane = page.getByRole("region", { name: /Your page so far/ });
        await expect(pane).toBeVisible({ timeout: 30_000 });
        await page.getByRole("tab", { name: CATEGORIES.find((c) => c.id === t.category)!.label }).click();
        const choice = page.getByRole("radio", { name: `${t.name}: ${t.hint}` });
        await choice.click();
        await expect(choice).toBeChecked();
        await expect(pane.locator(`article[data-layout="${t.layout}"]`)).toBeVisible();

        // The picture beside the settings is the page itself: it scrolls, and its menu works.
        await pane.scrollIntoViewIfNeeded();
        await toEnd(page, pane);
        await menuWorks(pane);

        await page.getByRole("button", { name: "Preview", exact: true }).filter({ visible: true }).click();
        const preview = page.getByRole("dialog", { name: "Preview of your portfolio" });
        const box = preview.getByRole("region", { name: "The page as they see it" });
        await expect(box.locator("article")).toBeVisible();
        expect(await faults(box), "at a computer's width").toEqual([]);
        await toEnd(page, box);
        await menuWorks(box);
        if (t.layout === "sidebar") {
          // Longer than the space: it scrolls by itself, down to its last link.
          const rail = box.locator("article > div").first();
          expect(await rail.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(20);
          await rail.evaluate((e) => (e.scrollTop = 0));
          await rail.hover();
          await page.mouse.wheel(0, 3000);
          await expect.poll(() => atEnd(rail)).toBe(true);
          await expect(rail.getByRole("link", { name: "Contact" })).toBeInViewport({ ratio: 0.95 });
        }

        // Each visitor's buttons, and one that leads out opens beside the editor, not over it.
        const end = box.getByRole("navigation", { name: "More on WonderWorks" });
        for (const [as, hero, last] of [["public", "Connect on WonderWorks", "What is WonderWorks?"], ["network", "Connect on WonderWorks", "My own portfolio"], ["connection", "Send a message", "See what's new in your network"]] as const) {
          await preview.getByLabel("As seen by").selectOption(as);
          await expect(box.getByRole("link", { name: hero }).first()).toBeVisible();
          await expect(end.getByRole("link", { name: last })).toBeVisible();
          await expect(box.getByRole("link", { name: /^(Courses on|Browse Skill Up)/ })).toHaveCount(1);
        }
        const [tab] = await Promise.all([page.waitForEvent("popup"), end.getByRole("link", { name: "My own portfolio" }).click()]);
        await tab.close();
        await expect(preview).toBeVisible();

        // The bar at the foot: a like and a comment are tried out here, and sent nowhere.
        const sent: string[] = [];
        const watch = (r: { url(): string }) => void (r.url().includes("/api/portfolio/talk") && sent.push(r.url()));
        page.on("request", watch);
        await box.getByRole("button", { name: /^Like/ }).click();
        await expect(box.getByRole("button", { name: /^Unlike, 1/ })).toBeVisible();
        await box.getByRole("link", { name: /^Comments/ }).click();
        await box.getByLabel("Your comment").fill("Trying this out");
        await box.getByRole("button", { name: "Post comment" }).click();
        await expect(box.getByRole("list").getByText("Trying this out")).toBeVisible();
        page.off("request", watch);
        expect(sent).toEqual([]);

        // The same on a phone, whose menu closes on what it led to.
        await preview.getByText("Phone", { exact: true }).click();
        await expect.poll(async () => (await box.locator("article").boundingBox())!.width).toBeLessThan(400);
        expect(await faults(box), "at a phone's width").toEqual([]);
        await toEnd(page, box);
        const menu = box.locator('nav[aria-label="On this page"] details');
        await menuWorks(box, async () => void (await menu.locator("summary").click()));
        await expect(menu).not.toHaveAttribute("open");
      });
    }
  });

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
