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
  await page.route("**/api/skill-up/courses/audio**", (r) => r.fulfill({ path: join(__dirname, "data", "lesson-sound.webm"), contentType: "audio/webm" }));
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
    await page.goto(`/app/skill-up/courses/${SLUG}?learn=1`);
  } else {
    await sampleCourse(page);
    if (options.clock) await page.clock.install();
    await openApp(page, `/app/skill-up/courses/${SLUG}?learn=1`);
  }
  await page.getByRole("button", { name: /^Play lesson 1\.1/ }).click();
  await expect.poll(async () => (await state(page)).time, { timeout: 30_000 }).toBeGreaterThan(0.3);
}

const lesson = (page: Page) => page.locator("#lesson");
const button = (page: Page, name: string) => lesson(page).getByRole("button", { name, exact: true });
/** What the learner hears and sees: the sound file's place when it leads (touch, audio only), else the video's. */
const state = (page: Page) =>
  lesson(page).evaluate((box) => {
    const video = box.querySelector("video");
    const lead = box.querySelector<HTMLElement>("[data-lead]")?.dataset.lead ?? "";
    const m = lead === "audio" ? box.querySelector("audio")! : video;
    return { lead, time: m?.currentTime ?? 0, length: m?.duration ?? 0, paused: m?.paused ?? true, ended: m?.ended ?? false, rate: m?.playbackRate ?? 1, muted: m?.muted ?? false, volume: m?.volume ?? 1, name: video?.getAttribute("aria-label") ?? "", fit: video ? getComputedStyle(video).objectFit : "", full: !!document.fullscreenElement, mini: !!document.pictureInPictureElement };
  });
/** The picture beside the sound: how far apart they are, and whether it's playing. */
const picture = (page: Page) =>
  lesson(page).evaluate((box) => {
    const [v, a] = [box.querySelector("video")!, box.querySelector("audio")!];
    return { apart: Math.abs(v.currentTime - a.currentTime), paused: v.paused, muted: v.muted, loaded: !!v.currentSrc && v.readyState > 0 };
  });
const becomes = (page: Page, part: Partial<Awaited<ReturnType<typeof state>>>) => expect.poll(() => state(page), { timeout: 15_000 }).toMatchObject(part);
const jump = (page: Page, share: number) =>
  lesson(page).evaluate((box, s) => {
    const m = box.querySelector<HTMLElement>("[data-lead]")!.dataset.lead === "audio" ? box.querySelector("audio")! : box.querySelector("video")!;
    m.currentTime = m.duration * s;
  }, share);
/** What a phone does to the page when it locks or another app opens: hides it and pauses the video, never the sound. */
const away = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
    if (h) document.querySelectorAll("video").forEach((v) => v.pause());
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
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

/** The sound alone, and back to the picture at the same moment. */
async function audioOnly(page: Page, phone: boolean) {
  await jump(page, 0.2);
  const at = (await state(page)).time;
  await press(page, phone, "Audio only");
  await becomes(page, { lead: "audio", paused: false, muted: false });
  expect((await state(page)).time).toBeGreaterThan(at - 1);
  await expect(lesson(page).getByText("Audio only", { exact: true })).toBeVisible();
  await expect.poll(async () => (await picture(page)).loaded).toBe(false);
  await press(page, phone, "Pause");
  await becomes(page, { paused: true });
  await press(page, phone, "Play");
  await becomes(page, { paused: false });
}

/** Locked, or in another app: the lesson plays on, the next one starts, and the picture catches up after. */
async function background(page: Page) {
  const before = await state(page);
  await away(page, true);
  await expect.poll(async () => (await state(page)).time, { timeout: 15_000 }).toBeGreaterThan(before.time + 2);
  await becomes(page, { paused: false, lead: "audio" });
  await nearEnd(page);
  await expect.poll(async () => (await state(page)).name, { timeout: 15_000 }).not.toBe(before.name);
  await expect.poll(async () => (await state(page)).time, { timeout: 15_000 }).toBeGreaterThan(1);
  await becomes(page, { paused: false, lead: "audio" });
  await away(page, false);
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

  test("PLAYER-001 on a computer: buttons, keys, seek bar, wide view, floating and full screen", async ({ page }, info) => {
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
    await test.step("The browser's own picture in picture", async () => {
      await gear(page, false, /Float over other apps/);
      await becomes(page, { mini: true });
      await gear(page, false, /Float over other apps/);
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
      await gear(page, true, /Float over other apps/);
      await becomes(page, { mini: true, full: false });
    });
  });

  test("PLAYER-004 audio only, and playing on with the phone locked or in another app", async ({ page }, info) => {
    info.skip(info.project.name === "firefox" || info.project.name === "webkit", "Chromium and Android");
    const phone = info.project.name === "Mobile Chrome";
    await playing(page);
    if (phone)
      await test.step("Video mode: the sound leads and the picture keeps step", async () => {
        await becomes(page, { lead: "audio", paused: false, muted: false });
        await expect.poll(() => picture(page), { timeout: 15_000 }).toMatchObject({ muted: true, paused: false });
        await expect.poll(async () => (await picture(page)).apart).toBeLessThan(0.35);
        await background(page);
        await expect.poll(async () => ((p) => p.loaded && !p.paused && p.apart < 0.35)(await picture(page)), { timeout: 15_000 }).toBe(true);
      });
    await test.step("Audio only", async () => {
      await audioOnly(page, phone);
      await info.attach("audio only", { body: await page.screenshot(), contentType: "image/png" });
      if (phone) await jump(page, 0);
      await background(page);
      await press(page, phone, "Audio only");
      await expect.poll(async () => ((p) => p.loaded && !p.paused && p.apart < 0.35)(await picture(page)), { timeout: 15_000 }).toBe(true);
      await becomes(page, { paused: false });
    });
  });

  test("PLAYER-005 a skip or a pause made while the sound takes over from the video is kept", async ({ page }, info) => {
    info.skip(info.project.name !== "Mobile Chrome" || LIVE, "Android phone, with the sound made slow to start");
    for (const [key, skipped] of [["l", 10], ["k", 0]] as const) {
      // The sound starts, but the player hears of it only when the test says so.
      await page.addInitScript(() => {
        const w = window as unknown as { begun?: boolean; carryOn?: () => void };
        const play = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = async function () {
          await play.call(this);
          if (this.tagName !== "AUDIO" || this.duration < 5 || w.begun) return;
          w.begun = true;
          await new Promise<void>((r) => (w.carryOn = r));
        };
      });
      await playing(page);
      await page.waitForFunction(() => (window as unknown as { begun?: boolean }).begun);
      const at = (await state(page)).time;
      await page.keyboard.press(key);
      await page.waitForTimeout(300);
      await page.evaluate(() => (window as unknown as { carryOn: () => void }).carryOn());
      await becomes(page, { lead: "audio", paused: key === "k" });
      const now = (await state(page)).time;
      expect(now).toBeGreaterThanOrEqual(at + skipped - 0.5);
      expect(now).toBeLessThan(at + skipped + 6);
      if (key === "k") expect(await lesson(page).evaluate((b) => b.querySelector("audio")!.paused)).toBe(true);
    }
  });

  test("PLAYER-006 sharing the lesson from this moment, and opening the link", async ({ page }, info) => {
    info.skip(LIVE || !["chromium", "Mobile Chrome"].includes(info.project.name), "The sample course, in Chromium");
    const touch = info.project.name !== "chromium";
    await playing(page);
    const sheet = page.getByRole("dialog", { name: "Share “One”" });
    await test.step("The video waits while the sheet is open, and plays on after", async () => {
      await jump(page, 0.3);
      await press(page, touch, "Share this lesson");
      await expect(sheet.getByLabel("Your message")).toHaveValue(/One/);
      await becomes(page, { paused: true });
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await becomes(page, { paused: false });
    });
    const link = await test.step("The link starts where the video is when asked to", async () => {
      await press(page, touch, "Share this lesson");
      const shown = sheet.getByText(/\/s\/skillup\//);
      await expect(shown).not.toHaveText(/[?&]t=/);
      await sheet.getByRole("checkbox", { name: /^Start at 0:\d\d$/ }).check();
      // The tags say it was shared by a member, never by whom (`sharedLink`, WORKS-99).
      await expect(shown).toHaveText(/\/s\/skillup\/ai-for-hr--1-1\?t=\d+&r=\w{8}&utm_source=share&utm_medium=member&utm_campaign=video$/);
      return new URL((await shown.textContent())!);
    });
    await test.step("It opens on that lesson, at that moment, and leaves the address clean", async () => {
      await page.goto(`/app/skill-up/courses/${SLUG}?lesson=1.1&${link.searchParams}`);
      await page.getByRole("button", { name: /^Play lesson 1\.1/ }).first().click();
      await expect.poll(async () => (await state(page)).time, { timeout: 30_000 }).toBeGreaterThan(Number(link.searchParams.get("t")) - 1);
      expect(new URL(page.url()).search).toBe("?learn=1");
    });
    await test.step("Share is offered when the last lesson ends", async () => {
      await page.goto(`/app/skill-up/courses/${SLUG}?lesson=1.3`);
      await page.getByRole("button", { name: /^Play lesson 1\.3/ }).first().click();
      await expect.poll(async () => (await state(page)).time, { timeout: 30_000 }).toBeGreaterThan(0.3);
      await jump(page, 0.97);
      await lesson(page).getByRole("button", { name: "Share this lesson" }).filter({ hasText: "Share this lesson" }).click({ timeout: 15_000 });
      await expect(page.getByRole("dialog", { name: "Share “Three”" })).toBeVisible();
    });
  });

  test("PLAYER-007 lessons start with sound; a mute lasts until the learner unmutes, and no longer", async ({ page, context }, info) => {
    info.skip(info.project.name === "firefox" || info.project.name === "webkit" || LIVE, "Chromium and Android, with the test video");
    const phone = info.project.name === "Mobile Chrome";
    const restart = async (p: Page) => {
      await p.reload();
      await lesson(p).getByRole("button", { name: /^Play lesson/ }).click();
      await expect.poll(async () => (await state(p)).time, { timeout: 30_000 }).toBeGreaterThan(0.3);
    };
    await playing(page);
    await becomes(page, { muted: false, volume: 1 });
    await press(page, phone, "Mute");
    await press(page, phone, "Next lesson");
    await expect.poll(async () => (await state(page)).name).toMatch(/^1\.2 /);
    await becomes(page, { muted: true, paused: false });
    await restart(page);
    await becomes(page, { muted: true });
    // The same course in a second tab, unmuted there.
    const other = await context.newPage();
    await sampleCourse(other);
    await other.goto(page.url());
    await restart(other);
    await becomes(other, { muted: true });
    await press(other, phone, "Unmute");
    await becomes(other, { muted: false });
    await becomes(page, { muted: false });
    // Another choice made in the first tab doesn't bring the mute back.
    await page.bringToFront();
    await page.keyboard.press("c");
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("wj.lesson-player") ?? "{}"))).toMatchObject({ captions: false, muted: false });
    await restart(page);
    await becomes(page, { muted: false });
    await page.keyboard.press("Shift+N");
    await expect.poll(async () => (await state(page)).name).toMatch(/^1\.3 /);
    await becomes(page, { muted: false, paused: false });
  });

  /** What the account holds of the course's last lesson. */
  const kept = async (page: Page) => {
    const { docs } = (await (await page.request.get("/api/state", { maxRetries: 1 })).json()) as { docs: Record<string, { state: { state: { courseLastLessons?: Record<string, { lesson: string; seconds?: number }> } } }> };
    const last = docs["wj.career"]?.state.state.courseLastLessons?.[SLUG];
    return last && { lesson: last.lesson, seconds: last.seconds ?? 0 };
  };
  /** The video waiting to be played: its lesson, its second, and that nothing moves. */
  const waits = async (page: Page, name: RegExp, seconds: number) => {
    await expect.poll(async () => (await state(page)).name, { timeout: 15_000 }).toMatch(name);
    await expect.poll(async () => Math.abs((await state(page)).time - seconds), { timeout: 15_000 }).toBeLessThan(1);
    await page.waitForTimeout(500);
    const at = await state(page);
    expect(at.paused).toBe(true);
    expect(Math.abs(at.time - seconds)).toBeLessThan(1);
  };

  test("PLAYER-008 the video is first on the page, its controls ready, and waits for Play", async ({ page }, info) => {
    info.skip(LIVE || !["chromium", "Mobile Chrome"].includes(info.project.name), "The sample course, in Chromium");
    await sampleCourse(page);
    let sounds = 0;
    page.on("request", (r) => (sounds += r.url().includes("/courses/audio") ? 1 : 0));
    await openApp(page, `/app/skill-up/courses/${SLUG}?learn=1`);
    await waits(page, /^1\.1 /, 0);
    const main = (await page.locator("#main").boundingBox())!;
    const box = (await lesson(page).boundingBox())!;
    // Nothing above it but the page's own margin.
    expect(box.y - main.y).toBeLessThan(40);
    for (const name of [/^Test course$/, /^1\.1 One$/]) expect((await page.getByRole("heading", { name }).boundingBox())!.y).toBeGreaterThan(box.y + box.height);
    for (const name of ["Settings", "Captions", "Audio only", "Full screen", "Mute", "Share this lesson", "Next lesson"]) await expect(button(page, name)).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("slider", { name: "Seek" })).toBeInViewport();
    expect(sounds).toBe(0);
    await info.attach("ready", { body: await page.screenshot(), contentType: "image/png" });
    // The page's edge under the video, on a phone.
    if (info.project.name !== "chromium") expect((await page.getByTestId("video-edge").boundingBox())!.y).toBeCloseTo(box.y + box.height, 0);
    // A phone's own captions, turned on by its settings, give way to the player's.
    const own = () => lesson(page).evaluate((b) => b.querySelector("video")!.textTracks[0]?.mode);
    await lesson(page).evaluate((b) => void (b.querySelector("video")!.textTracks[0].mode = "showing"));
    await expect.poll(own).toBe("hidden");
    // The gear isn't under the big play button.
    await button(page, "Settings").click();
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Play lesson 1\.1/ })).toBeHidden();
    await closeGear(page);
    // Pressing the picture plays it too.
    await page.getByTestId("video-surface").click({ position: { x: box.width * 0.3, y: box.height * 0.5 } });
    await becomes(page, { paused: false });
    await expect.poll(async () => (await state(page)).time).toBeGreaterThan(0.3);
  });

  test("PLAYER-009 it carries on from the second it was left at: after a pause, after leaving while it plays, and on another device", async ({ page, browser }, info) => {
    info.skip(LIVE || !["chromium", "Mobile Chrome"].includes(info.project.name), "The sample course, in Chromium");
    test.slow();
    const phone = info.project.name === "Mobile Chrome";
    await playing(page);
    if (phone) await becomes(page, { lead: "audio" });
    await test.step("Paused, then opened again", async () => {
      await jump(page, 0.5);
      await press(page, phone, "Pause");
      await becomes(page, { paused: true });
      const { time } = await state(page);
      await expect.poll(() => kept(page), { timeout: 15_000 }).toEqual({ lesson: "1.1", seconds: Math.floor(time) });
      await page.reload();
      await waits(page, /^1\.1 /, Math.floor(time));
      await info.attach("left part-way", { body: await page.screenshot(), contentType: "image/png" });
      const play = page.getByRole("button", { name: /^Play lesson 1\.1 from 0:\d\d$/ });
      await play.click();
      await becomes(page, { paused: false });
      if (phone) await becomes(page, { lead: "audio" });
      const on = (await state(page)).time;
      expect(on).toBeGreaterThanOrEqual(Math.floor(time) - 0.5);
      expect(on).toBeLessThan(time + 8);
    });
    await test.step("Left while it plays, on another page of the app", async () => {
      await press(page, phone, "Next lesson");
      await expect.poll(async () => (await state(page)).name).toMatch(/^1\.2 /);
      await becomes(page, { paused: false });
      await expect.poll(async () => (await state(page)).time).toBeGreaterThan(0.3);
      await jump(page, 0.3);
      await expect.poll(async () => (await state(page)).time).toBeGreaterThan(12);
      const { time } = await state(page);
      await page.getByRole("link", { name: "About this course" }).click();
      await expect(page.getByRole("button", { name: "Continue: lesson 1.2" })).toBeVisible();
      // The lesson opened is saved first, then the second it was left at.
      await expect.poll(async () => ((k) => (k?.lesson === "1.2" ? k.seconds : 0))(await kept(page)), { timeout: 15_000 }).toBeGreaterThanOrEqual(Math.floor(time));
      expect((await kept(page))!.seconds).toBeLessThan(time + 8);
      // It went on in the small window (small-video.spec.ts): closed, it says where it got to.
      await page.getByRole("button", { name: "Close the video" }).press("Enter");
      await expect(page.getByTestId("small-window")).toHaveCount(0);
      await page.waitForTimeout(2500);
    });
    await test.step("On another device", async () => {
      const at = (await kept(page))!;
      const context = await browser.newContext();
      await context.addCookies(await page.context().cookies());
      const other = await context.newPage();
      await sampleCourse(other);
      await other.goto(`/app/skill-up/courses/${SLUG}?learn=1`);
      await waits(other, /^1\.2 /, at.seconds);
      // Watched to its end there: the next lesson, from its beginning.
      await other.getByRole("button", { name: /^Play lesson 1\.2/ }).click();
      await becomes(other, { paused: false });
      await nearEnd(other);
      await expect.poll(async () => (await state(other)).name, { timeout: 15_000 }).toMatch(/^1\.3 /);
      await expect.poll(() => kept(other).then((k) => k?.lesson), { timeout: 15_000 }).toBe("1.3");
      await context.close();
      // What it said on closing has landed.
      await page.waitForTimeout(1500);
    });
    await test.step("A page that only waited says nothing over it", async () => {
      await page.goto(`/app/skill-up/courses/${SLUG}?learn=1`);
      const before = (await kept(page))!;
      // Left in its first five seconds, a video starts at its beginning.
      await waits(page, /^1\.3 /, before.seconds > 5 ? before.seconds : 0);
      await away(page, true);
      await away(page, false);
      await page.waitForTimeout(1500);
      expect(await kept(page)).toEqual(before);
    });
  });

  test("PLAYER-010 it plays on while the page scrolls: in view on an upright phone, out of the way on a computer", async ({ page }, info) => {
    info.skip(LIVE || !["chromium", "Mobile Chrome"].includes(info.project.name), "The sample course, in Chromium");
    const phone = info.project.name === "Mobile Chrome";
    await playing(page);
    if (phone) await becomes(page, { lead: "audio" });
    // The test course is short: a low window makes its page longer than the screen.
    else await page.setViewportSize({ width: 1280, height: 420 });
    const foot = () => page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await foot();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300);
    const { time } = await state(page);
    await expect.poll(async () => (await state(page)).time, { timeout: 15_000 }).toBeGreaterThan(time + 2);
    await becomes(page, { paused: false, muted: false });
    if (phone) {
      await expect(page.getByTestId("video-surface")).toBeInViewport({ ratio: 0.98 });
      await expect.poll(async () => (await picture(page)).paused).toBe(false);
      await info.attach("scrolled", { body: await page.screenshot(), contentType: "image/png" });
      // Its menu is over the bar at the foot of the screen.
      await press(page, true, "Settings");
      await page.getByRole("menuitem", { name: /Playback speed/ }).tap();
      await closeGear(page);
      // On its side it would take the whole screen, so it scrolls away, and plays on.
      await page.setViewportSize({ width: 800, height: 360 });
      await foot();
      await expect(page.getByTestId("video-surface")).not.toBeInViewport();
      await becomes(page, { paused: false });
    } else await expect(page.getByTestId("video-surface")).not.toBeInViewport();
  });

  test("PLAYER-003 the sleep timer pauses the lesson when its minutes are up", async ({ page }, info) => {
    info.skip(info.project.name === "firefox" || info.project.name === "webkit", "Chromium and Android");
    await playing(page, { clock: true });
    await sleepTimer(page, info.project.name === "Mobile Chrome");
  });
});
