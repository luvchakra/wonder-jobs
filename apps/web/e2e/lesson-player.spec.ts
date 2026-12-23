import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { CLEANUP_TIMEOUT_MS, createTestAccount, removeTestAccount, signInThroughUI, skipOnboardingIfShown, supabaseConfigured, type TestAccount } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";

/**
 * Every control of the Skill Up lesson player (WJ-1065). Against a deployment (PLAYWRIGHT_BASE_URL) it plays a real
 * course's lessons on a disposable account; without Supabase it plays a small test video in the same page.
 */
const SLUG = "ai-for-hr";
const LIVE = !!process.env.PLAYWRIGHT_BASE_URL;
const accounts: TestAccount[] = [];

async function sampleCourse(page: Page) {
  const lesson = (id: string, title: string) => ({ id, title, goal: "A test lesson.", seconds: 40, file: `test-${id}` });
  const course = { slug: SLUG, title: "Test course", area: "AI", summary: "For tests.", level: "beginner", interests: ["ai"], skills: ["Testing"], status: "live", modules: [{ title: "Start", lessons: [lesson("1.1", "One"), lesson("1.2", "Two"), lesson("1.3", "Three")] }] };
  const film = readFileSync(join(__dirname, "data", "lesson.webm"));
  await page.route("**/api/skill-up/courses", (r) => r.fulfill({ json: { courses: [course] } }));
  await page.route("**/api/skill-up/courses/video**", (r) => r.fulfill({ json: { url: `/e2e-lesson.webm?${new URL(r.request().url()).searchParams.get("lesson")}`, captions: "WEBVTT\n\n00:00.000 --> 00:39.900\nA test caption.\n" } }));
  await page.route("**/e2e-lesson.webm**", (r) => {
    const [from, to] = (/bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? "") ?? ["", "0", ""]).slice(1);
    const end = to ? Math.min(Number(to), film.length - 1) : film.length - 1;
    return r.fulfill({ status: 206, body: film.subarray(Number(from), end + 1), headers: { "content-type": "video/webm", "accept-ranges": "bytes", "content-range": `bytes ${from}-${end}/${film.length}` } });
  });
}

/** The course page, signed in, with lesson 1.1 playing. */
async function playing(page: Page, options: { clock?: boolean } = {}) {
  if (LIVE) {
    const account = await createTestAccount("player");
    accounts.push(account);
    await signInThroughUI(page, account);
    await skipOnboardingIfShown(page);
    if (options.clock) await page.clock.install();
    await page.goto(`/app/skill-up/courses/${SLUG}`);
  } else {
    await sampleCourse(page);
    if (options.clock) await page.clock.install();
    await openApp(page, `/app/skill-up/courses/${SLUG}`);
  }
  await page.getByRole("button", { name: /^Play lesson 1\.1/ }).click();
  await expect.poll(async () => (await state(page)).time, { timeout: 30_000 }).toBeGreaterThan(0.3);
}

const lesson = (page: Page) => page.locator("#lesson");
const button = (page: Page, name: string) => lesson(page).getByRole("button", { name, exact: true });
const state = (page: Page) =>
  lesson(page)
    .locator("video")
    .first()
    .evaluate((v: HTMLVideoElement) => ({ time: v.currentTime, length: v.duration, paused: v.paused, ended: v.ended, rate: v.playbackRate, muted: v.muted, volume: v.volume, name: v.getAttribute("aria-label") ?? "", fit: getComputedStyle(v).objectFit, full: !!document.fullscreenElement, mini: !!document.pictureInPictureElement }));
const becomes = (page: Page, part: Partial<Awaited<ReturnType<typeof state>>>) => expect.poll(() => state(page), { timeout: 15_000 }).toMatchObject(part);
const jump = (page: Page, share: number) =>
  lesson(page)
    .locator("video")
    .first()
    .evaluate((v: HTMLVideoElement, s) => {
      v.currentTime = v.duration * s;
    }, share);
const nearEnd = (page: Page) => jump(page, 0.985);
const on = (page: Page, name: RegExp | string) => page.getByRole("menuitemcheckbox", { name });

/** Shows the controls (touch hides them after three seconds), then opens the gear. */
async function controls(page: Page, phone: boolean) {
  const surface = page.getByTestId("video-surface");
  if (!phone) return surface.hover({ position: { x: 60, y: 40 } });
  await surface.scrollIntoViewIfNeeded();
  const box = (await surface.boundingBox())!;
  const live = () => button(page, "Settings").evaluate((b) => getComputedStyle(b).pointerEvents === "auto");
  await expect(async () => {
    if (!(await live())) await page.touchscreen.tap(box.x + box.width * 0.42, box.y + box.height * 0.1);
    await page.waitForTimeout(150);
    expect(await live()).toBe(true);
  }).toPass({ timeout: 10_000 });
}
async function press(page: Page, phone: boolean, name: string) {
  await controls(page, phone);
  await (phone ? button(page, name).tap() : button(page, name).click());
}
async function gear(page: Page, phone: boolean, ...rows: RegExp[]) {
  await press(page, phone, "Settings");
  for (const name of rows) {
    const row = page.getByRole("menuitem", { name }).or(page.getByRole("menuitemradio", { name })).or(page.getByRole("menuitemcheckbox", { name }));
    await (phone ? row.first().tap() : row.first().click());
  }
}
async function closeGear(page: Page) {
  if (await page.getByRole("menu").isVisible()) await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
}

/** What the gear does, the same on a phone and a computer. */
async function everySetting(page: Page, phone: boolean) {
  await test.step("Playback speed", async () => {
    await gear(page, phone, /Playback speed/, /^1\.5×$/);
    await becomes(page, { rate: 1.5 });
    await gear(page, phone, /Playback speed/, /^Normal$/);
    await becomes(page, { rate: 1 });
  });
  await test.step("Captions: sizes, off and on", async () => {
    await jump(page, 0.3);
    const words = lesson(page).locator("p > span.box-decoration-clone");
    await expect(words).toBeVisible();
    const size = () => words.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    await gear(page, phone, /Captions/, /small text/);
    const small = await size();
    await gear(page, phone, /Captions/, /large text/);
    expect(await size()).toBeGreaterThan(small);
    await gear(page, phone, /Captions/, /^Off$/);
    await expect(words).toBeHidden();
    await press(page, phone, "Captions");
    await expect(words).toBeVisible();
  });
  await test.step("Loop lesson", async () => {
    await gear(page, phone, /Loop lesson/);
    await expect(on(page, /Loop lesson/)).toBeChecked();
    await closeGear(page);
    const { name } = await state(page);
    await nearEnd(page);
    await expect.poll(async () => (await state(page)).time, { timeout: 15_000 }).toBeLessThan(5);
    await becomes(page, { name, paused: false });
    await gear(page, phone, /Loop lesson/);
    await closeGear(page);
  });
  await test.step("Sleep timer: end of lesson", async () => {
    await gear(page, phone, /Sleep timer/, /End of lesson/);
    const { name } = await state(page);
    await nearEnd(page);
    await becomes(page, { name, ended: true });
    await page.waitForTimeout(1500);
    await becomes(page, { name, ended: true });
    await press(page, phone, "Watch again");
    await becomes(page, { name, paused: false });
  });
  await test.step("Autoplay off, then on", async () => {
    await gear(page, phone, /Autoplay next lesson/);
    await expect(on(page, /Autoplay/)).not.toBeChecked();
    await closeGear(page);
    const { name } = await state(page);
    await nearEnd(page);
    await becomes(page, { name, ended: true });
    await gear(page, phone, /Autoplay next lesson/);
    await closeGear(page);
    await press(page, phone, "Watch again");
    await becomes(page, { paused: false });
    await nearEnd(page);
    await expect.poll(async () => (await state(page)).name, { timeout: 15_000 }).not.toBe(name);
    await becomes(page, { paused: false });
  });
}

/** The sleep timer in minutes, with the page's clock moved on. */
async function sleepTimer(page: Page, phone: boolean) {
  await gear(page, phone, /Loop lesson/);
  await closeGear(page);
  await gear(page, phone, /Sleep timer/, /^10 minutes$/);
  await page.clock.fastForward("09:00");
  await becomes(page, { paused: false });
  await page.clock.fastForward("01:05");
  await becomes(page, { paused: true, ended: false });
}

const removeAccounts = async (browser: Browser) => {
  for (const a of accounts.splice(0)) await removeTestAccount(browser, a);
};

test.describe("Lesson player", () => {
  test.describe.configure({ timeout: 240_000 });
  test.beforeEach(({}, info) => info.skip(LIVE && !supabaseConfigured(), "BLOCKED: needs Supabase admin credentials to create a disposable account"));
  // A local build on Supabase has no course videos; its other journeys are elsewhere.
  test.beforeEach(({}, info) => info.skip(!LIVE && supabaseConfigured(), "Runs without Supabase, or against a deployment"));
  test.afterAll(async ({ browser }) => {
    test.setTimeout(CLEANUP_TIMEOUT_MS);
    await removeAccounts(browser);
  });

  test("PLAYER-001 on a computer: buttons, keys, seek bar, wide view, mini player and full screen", async ({ page }, info) => {
    info.skip(info.project.name !== "chromium", "Desktop Chromium");
    await playing(page);
    await everySetting(page, false);
    await test.step("Keys", async () => {
      await press(page, false, "Pause");
      await jump(page, 0.2);
      const at = (await state(page)).time;
      await page.keyboard.press("l");
      await expect.poll(async () => (await state(page)).time).toBeCloseTo(at + 10, 0);
      await page.keyboard.press("j");
      await expect.poll(async () => (await state(page)).time).toBeCloseTo(at, 0);
      await page.keyboard.press("5");
      await expect.poll(async () => ((s) => s.time / s.length)(await state(page))).toBeCloseTo(0.5, 1);
      await page.keyboard.press("m");
      await becomes(page, { muted: true });
      await page.keyboard.press("m");
      await page.keyboard.press("Shift+>");
      await becomes(page, { muted: false, rate: 1.25 });
      await page.keyboard.press("Shift+<");
      await page.keyboard.press("k");
      await becomes(page, { paused: false, rate: 1 });
    });
    await test.step("Volume", async () => {
      await controls(page, false);
      await button(page, "Mute").hover();
      await page.getByRole("slider", { name: "Volume" }).fill("0.3");
      await becomes(page, { volume: 0.3 });
    });
    await test.step("Seek bar, with its picture", async () => {
      await page.getByRole("slider", { name: "Seek" }).scrollIntoViewIfNeeded();
      const bar = (await page.getByRole("slider", { name: "Seek" }).boundingBox())!;
      await page.mouse.move(bar.x + bar.width * 0.4, bar.y + bar.height / 2);
      await expect(lesson(page).locator("video")).toHaveCount(2);
      await page.mouse.down();
      await page.mouse.move(bar.x + bar.width * 0.2, bar.y + bar.height / 2);
      await page.mouse.up();
      await expect.poll(async () => ((s) => s.time / s.length)(await state(page))).toBeCloseTo(0.2, 1);
    });
    await test.step("Previous and next lesson", async () => {
      await press(page, false, "Previous lesson");
      await expect.poll(async () => (await state(page)).name).toMatch(/^1\.1 /);
      await becomes(page, { paused: false });
      await press(page, false, "Next lesson");
      await expect.poll(async () => (await state(page)).name).toMatch(/^1\.2 /);
      await becomes(page, { paused: false });
    });
    await test.step("Wide view", async () => {
      const width = async () => (await lesson(page).boundingBox())!.width;
      const before = await width();
      await press(page, false, "Wide view");
      await expect.poll(width).toBeGreaterThan(before + 100);
      await press(page, false, "Default view");
      await expect.poll(width).toBe(before);
    });
    await test.step("Full screen, kept into the next lesson", async () => {
      await press(page, false, "Full screen");
      await becomes(page, { full: true });
      await jump(page, 0);
      await press(page, false, "Next lesson");
      await expect.poll(async () => (await state(page)).name).toMatch(/^(1\.3|2\.1) /);
      await becomes(page, { full: true, paused: false });
      await page.keyboard.press("f");
      await becomes(page, { full: false });
    });
    await test.step("Mini player", async () => {
      await press(page, false, "Mini player");
      await becomes(page, { mini: true });
      await press(page, false, "Mini player");
      await becomes(page, { mini: false });
    });
  });

  test("PLAYER-002 on a phone: settings, gestures, full screen, mini player and lock", async ({ page, context }, info) => {
    info.skip(info.project.name !== "Mobile Chrome", "Android phone");
    await playing(page);
    await everySetting(page, true);
    const surface = page.getByTestId("video-surface");
    const cdp = await context.newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await test.step("Double tap skips 10 seconds", async () => {
      await jump(page, 0.2);
      const box = (await surface.boundingBox())!;
      const at = (await state(page)).time;
      for (let i = 0; i < 2; i++) await page.touchscreen.tap(box.x + box.width * 0.92, box.y + box.height * 0.3);
      await expect.poll(async () => (await state(page)).time).toBeGreaterThan(at + 9);
      await page.waitForTimeout(1000);
      const then = (await state(page)).time;
      for (let i = 0; i < 2; i++) await page.touchscreen.tap(box.x + box.width * 0.08, box.y + box.height * 0.3);
      await expect.poll(async () => (await state(page)).time).toBeLessThan(then - 5);
      await page.waitForTimeout(1000);
    });
    await test.step("Mute", async () => {
      await press(page, true, "Mute");
      await becomes(page, { muted: true });
      await press(page, true, "Unmute");
      await becomes(page, { muted: false });
    });
    let upright = { width: 412, height: 839 };
    await test.step("Full screen, sideways, with the whole gear menu in sight", async () => {
      upright = page.viewportSize()!;
      await press(page, true, "Full screen");
      await page.setViewportSize({ width: 800, height: 360 });
      await becomes(page, { full: true });
      await jump(page, 0);
      await press(page, true, "Settings");
      const last = page.getByRole("menuitem", { name: "Lock screen" });
      await expect(last).toBeInViewport({ ratio: 1 });
      const [menu, row] = [await page.getByRole("menu").boundingBox(), await last.boundingBox()];
      expect(row!.y + row!.height).toBeLessThanOrEqual(menu!.y + menu!.height);
      await info.attach("menu", { body: await page.screenshot(), contentType: "image/png" });
      await closeGear(page);
    });
    await test.step("Pinch, press and hold", async () => {
      await touch("touchStart", [[300, 100], [340, 100]]);
      await touch("touchMove", [[200, 100], [480, 100]]);
      await touch("touchEnd", []);
      await becomes(page, { fit: "cover" });
      await touch("touchStart", [[200, 100], [480, 100]]);
      await touch("touchMove", [[300, 100], [340, 100]]);
      await touch("touchEnd", []);
      await becomes(page, { fit: "contain", paused: false });
      await page.waitForTimeout(3500);
      await touch("touchStart", [[400, 80]]);
      await becomes(page, { rate: 2 });
      await touch("touchEnd", []);
      await becomes(page, { rate: 1 });
    });
    await test.step("Lock screen", async () => {
      await gear(page, true, /Lock screen/);
      const before = await state(page);
      for (let i = 0; i < 2; i++) await page.touchscreen.tap(740, 120);
      await page.waitForTimeout(600);
      const after = await state(page);
      expect(after.paused).toBe(false);
      expect(after.time - before.time).toBeLessThan(6);
      await page.getByRole("button", { name: "Unlock screen" }).tap();
      await press(page, true, "Pause");
      await becomes(page, { paused: true });
      await press(page, true, "Play");
    });
    await test.step("Swipe down leaves full screen", async () => {
      await page.waitForTimeout(3500);
      await touch("touchStart", [[400, 40]]);
      await touch("touchMove", [[400, 140]]);
      await touch("touchMove", [[400, 240]]);
      await touch("touchEnd", []);
      await becomes(page, { full: false });
      // Out of full screen the phone turns back.
      await page.setViewportSize(upright);
    });
    await test.step("Mini player from full screen", async () => {
      await press(page, true, "Full screen");
      await becomes(page, { full: true });
      await gear(page, true, /Mini player/);
      await becomes(page, { mini: true, full: false });
    });
  });

  test("PLAYER-003 the sleep timer pauses the lesson when its minutes are up", async ({ page }, info) => {
    info.skip(info.project.name === "firefox" || info.project.name === "webkit", "Chromium and Android");
    await playing(page, { clock: true });
    await sleepTimer(page, info.project.name === "Mobile Chrome");
  });
});
