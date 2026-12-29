import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** A course's video plays on in a small window while the member uses the rest of the app, as on YouTube (WJ-1806). */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL && !process.env.PLAYWRIGHT_BASE_URL.includes("localhost"), "Uses the sample candidate, which only a local server has.");

const SLUG = "ai-for-hr";
const COURSE = `/app/skill-up/courses/${SLUG}`;

async function playing(page: Page, courses = [SLUG]) {
  const lesson = (id: string, title: string) => ({ id, title, goal: "A test lesson.", seconds: 40, file: `test-${id}` });
  const course = (slug: string) => ({ slug, title: `Course ${slug}`, area: "AI", summary: "For tests.", level: "beginner", interests: ["ai"], skills: ["Testing"], status: "live", modules: [{ title: "Start", lessons: [lesson("1.1", "One"), lesson("1.2", "Two")] }] });
  const film = readFileSync(join(__dirname, "data", "lesson.webm"));
  await page.route("**/api/skill-up/courses", (r) => r.fulfill({ json: { courses: courses.map(course) } }));
  await page.route("**/api/skill-up/courses/video**", (r) => r.fulfill({ json: { url: `/e2e-lesson.webm?${new URL(r.request().url()).searchParams.toString().replace(/\W/g, "")}`, captions: "WEBVTT\n\n00:00.000 --> 00:39.900\nA test caption.\n" } }));
  await page.route("**/api/skill-up/courses/audio**", (r) => r.fulfill({ path: join(__dirname, "data", "lesson-sound.webm"), contentType: "audio/webm" }));
  await page.route("**/e2e-lesson.webm**", (r) => {
    const [from, to] = (/bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? "") ?? ["", "0", ""]).slice(1);
    const end = to ? Math.min(Number(to), film.length - 1) : film.length - 1;
    return r.fulfill({ status: 206, body: film.subarray(Number(from), end + 1), headers: { "content-type": "video/webm", "accept-ranges": "bytes", "content-range": `bytes ${from}-${end}/${film.length}` } });
  });
  await openApp(page, `${COURSE}?learn=1`);
  await page.getByRole("button", { name: /^Play lesson 1\.1/ }).click();
  await expect.poll(async () => (await sound(page)).time, { timeout: 30_000 }).toBeGreaterThan(1);
  // From here on, any stop, restart or second player is noticed.
  await page.evaluate(() => {
    const w = window as unknown as { stops: string[]; first: Element | null };
    w.stops = [];
    w.first = document.querySelector("[data-shell] video");
    for (const m of document.querySelectorAll("[data-shell] video, [data-shell] audio")) for (const t of ["pause", "emptied"]) m.addEventListener(t, () => w.stops.push(`${m.tagName} ${t}`));
  });
}
const shell = (page: Page) => page.locator("[data-shell]");
const small = (page: Page) => page.getByTestId("small-window");
/** What is heard: the sound file when it leads (touch), else the video. */
const sound = (page: Page) =>
  shell(page).evaluate((box) => {
    const m = box.querySelector<HTMLElement>("[data-lead]")?.dataset.lead === "audio" ? box.querySelector("audio") : box.querySelector("video");
    return { time: m?.currentTime ?? 0, paused: m?.paused ?? true, name: box.querySelector("video")?.getAttribute("aria-label") ?? "" };
  });
/** Never paused, reloaded or replaced since it started, and still moving. */
async function unbroken(page: Page) {
  expect(await page.evaluate(() => (window as unknown as { stops: string[] }).stops)).toEqual([]);
  expect(await page.evaluate(() => document.querySelector("[data-shell] video") === (window as unknown as { first: Element }).first)).toBe(true);
  const at = (await sound(page)).time;
  await expect.poll(async () => (await sound(page)).time).toBeGreaterThan(at + 0.3);
}
const settled = (page: Page) => page.waitForFunction(() => !document.querySelector("[data-shell]")?.parentElement?.getAnimations().length);
/** Taps the window, then one of its buttons. */
async function press(page: Page, name: string, phone: boolean) {
  await settled(page);
  if (phone) {
    const b = (await small(page).boundingBox())!;
    const button = small(page).getByRole("button", { name });
    if (await button.evaluate((e) => getComputedStyle(e).pointerEvents === "none")) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height - 14);
    await button.tap();
  } else {
    await small(page).hover();
    await small(page).getByRole("button", { name }).click();
  }
}
const phoneOnly = (name: string) => test.skip(name !== "Mobile Chrome", "Android phone");

test("SMALL-001 pulling the video down shrinks it, it plays on through the app, and its middle button goes back", async ({ page, context }, info) => {
  phoneOnly(info.project.name);
  await playing(page);
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...points: [number, number][]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const pull = async (by: number, hold = 0, quick = false) => {
    const b = (await shell(page).boundingBox())!;
    const [x, y] = [b.x + b.width * 0.3, b.y + b.height * 0.25];
    await touch("touchStart", [x, y]);
    if (hold) await page.waitForTimeout(hold);
    const steps = quick ? 3 : 8;
    for (let i = 1; i <= steps; i++) {
      await touch("touchMove", [x, y + (by * i) / steps]);
      if (!quick) await page.waitForTimeout(25);
    }
    if (!quick) await page.waitForTimeout(120);
  };
  const full = (await shell(page).boundingBox())!;
  await test.step("It follows the thumb, and a short pull goes back", async () => {
    await pull(60);
    const on = (await shell(page).boundingBox())!;
    expect(on.width).toBeLessThan(full.width);
    expect(on.y).toBeGreaterThan(full.y + 40);
    await touch("touchEnd");
    await settled(page);
    expect((await shell(page).boundingBox())!).toEqual(full);
    await expect(small(page)).toHaveCount(0);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
  await test.step("Held first, then pulled well down", async () => {
    await pull(320, 700);
    await info.attach("part way", { body: await page.screenshot(), contentType: "image/png" });
    await touch("touchEnd");
    await expect(small(page)).toBeVisible();
    await settled(page);
    const b = (await small(page).boundingBox())!;
    const bar = (await page.locator("[data-bottom-bar]").boundingBox())!;
    expect(b.x + b.width).toBeGreaterThan(page.viewportSize()!.width - 24);
    expect(b.y + b.height).toBeLessThan(bar.y);
    expect(await shell(page).evaluate((e) => e.querySelector("audio")!.playbackRate)).toBe(1);
    await unbroken(page);
  });
  await test.step("Every section, by the bottom bar and the top bar", async () => {
    for (const name of [/^Find/, /^Saved/, /^You/]) {
      await page.locator("[data-bottom-bar]").getByRole("link", { name }).tap();
      await expect(page).not.toHaveURL(/skill-up/);
      await expect(small(page)).toBeVisible();
      await unbroken(page);
    }
    await page.goBack();
    await expect(small(page)).toBeVisible();
    await unbroken(page);
  });
  await test.step("The way back", async () => {
    await press(page, "Open the course", true);
    await expect(page).toHaveURL(new RegExp(`${COURSE}\\?learn=1`));
    await expect(small(page)).toHaveCount(0);
    await settled(page);
    expect((await shell(page).boundingBox())!).toEqual(full);
    await unbroken(page);
  });
  await test.step("A flick is enough", async () => {
    await page.waitForTimeout(400);
    await pull(110, 0, true);
    await touch("touchEnd");
    await expect(small(page)).toBeVisible();
  });
  await test.step("It moves to another corner, and the page stays put", async () => {
    await settled(page);
    const b = (await small(page).boundingBox())!;
    await touch("touchStart", [b.x + 60, b.y + 90]);
    for (let i = 1; i <= 6; i++) await touch("touchMove", [b.x + 60 - 30 * i, b.y + 90 - 80 * i]);
    await page.waitForTimeout(120);
    await touch("touchEnd");
    await settled(page);
    const at = (await small(page).boundingBox())!;
    expect(at.x).toBeLessThan(24);
    expect(at.y).toBeLessThan(200);
  });
  await test.step("Closed, its place is kept", async () => {
    const at = (await sound(page)).time;
    await press(page, "Close the video", true);
    await expect(small(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Play lesson 1\.1 from/ })).toBeVisible();
    await expect.poll(async () => (await sound(page)).time).toBeGreaterThan(at - 1.5);
    expect((await sound(page)).paused).toBe(true);
  });
});

test("SMALL-002 leaving the page while it plays shrinks it by itself; paused, it's left behind", async ({ page }, info) => {
  const phone = info.project.name === "Mobile Chrome";
  test.skip(!phone && info.project.name !== "chromium", "Chromium and Android");
  await playing(page);
  await test.step("A menu item", async () => {
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: /^Find/ }).first().click();
    await expect(page).toHaveURL(/\/app\/jobs/);
    await expect(small(page)).toBeVisible();
    await unbroken(page);
  });
  await test.step("Back, and it's at its place again, playing", async () => {
    await page.goBack();
    await expect(page).toHaveURL(/learn=1/);
    await expect(small(page)).toHaveCount(0);
    await unbroken(page);
  });
  await test.step("A link inside the page", async () => {
    await page.getByRole("link", { name: "About this course" }).click();
    await expect(small(page)).toBeVisible();
    await unbroken(page);
    await press(page, "Open the course", phone);
    await expect(small(page)).toHaveCount(0);
    await unbroken(page);
  });
  await test.step("Something opened over the page leaves it alone", async () => {
    if (phone) await page.getByRole("button", { name: "Profile menu" }).click();
    else await page.keyboard.press("Control+k");
    await expect(page.getByRole(phone ? "menu" : "dialog").first()).toBeVisible();
    await expect(small(page)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(small(page)).toHaveCount(0);
    await unbroken(page);
  });
  await test.step("Paused, it isn't followed around", async () => {
    await page.keyboard.press("k");
    await expect.poll(async () => (await sound(page)).paused).toBe(true);
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: /^Saved/ }).first().click();
    await expect(page).toHaveURL(/\/saved/);
    await expect(shell(page)).toHaveCount(0);
  });
});

test("SMALL-003 the next lesson follows in the small window, and what's watched counts", async ({ page }, info) => {
  const phone = info.project.name === "Mobile Chrome";
  test.skip(!phone && info.project.name !== "chromium", "Chromium and Android");
  await playing(page);
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: /^Find/ }).first().click();
  await expect(small(page)).toBeVisible();
  const end = () =>
    shell(page).evaluate((box) => {
      const m = box.querySelector<HTMLElement>("[data-lead]")!.dataset.lead === "audio" ? box.querySelector("audio")! : box.querySelector("video")!;
      m.currentTime = m.duration * 0.985;
    });
  await end();
  await expect.poll(async () => (await sound(page)).name, { timeout: 15_000 }).toMatch(/^1\.2 /);
  await expect.poll(async () => (await sound(page)).time, { timeout: 15_000 }).toBeGreaterThan(0.5);
  // A link that names another of its lessons plays that one, at its place.
  const to = (path: string) => page.evaluate((p) => (window as unknown as { next: { router: { push: (h: string) => void } } }).next.router.push(p), path);
  await to(`${COURSE}?lesson=1.1&play=1`);
  await expect.poll(async () => (await sound(page)).name).toMatch(/^1\.1 /);
  await expect(small(page)).toHaveCount(0);
  await expect.poll(async () => (await sound(page)).paused).toBe(false);
  await page.waitForTimeout(500);
  await to("/app/you");
  await expect(small(page)).toBeVisible();
  await end();
  await expect.poll(async () => (await sound(page)).name, { timeout: 15_000 }).toMatch(/^1\.2 /);
  await expect.poll(async () => (await sound(page)).time, { timeout: 15_000 }).toBeGreaterThan(0.5);
  await end();
  await expect(small(page).getByRole("button", { name: "Watch again" })).toBeVisible({ timeout: 15_000 });
  await press(page, "Open the course", phone);
  await expect(page.getByText("Completed", { exact: false }).first()).toBeVisible();
});

test("SMALL-004 another course's video takes over, and a test closes it", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "Desktop Chromium");
  await playing(page, [SLUG, "ai-basics"]);
  await shell(page).evaluate((b) => (b.querySelector("video")!.currentTime = 20));
  await page.getByRole("link", { name: "About this course" }).click();
  await page.getByRole("link", { name: /Course ai-basics/ }).first().click();
  await expect(page).toHaveURL(/ai-basics/);
  await expect(small(page)).toBeVisible();
  await unbroken(page);
  await page.getByRole("button", { name: /^(Start course|Preview Course|Start)/ }).first().click();
  await expect(small(page)).toHaveCount(0);
  await expect.poll(() => shell(page).evaluate((b) => b.querySelector("video")!.currentSrc)).toContain("aibasics");
  await expect.poll(async () => (await sound(page)).time).toBeGreaterThan(0.3);
  // The first one's place was kept.
  await page.getByRole("link", { name: "About this course" }).click();
  await page.getByRole("link", { name: /Course ai-for-hr/ }).first().click();
  await page.getByRole("button", { name: /^Continue/ }).first().click();
  await expect.poll(() => shell(page).evaluate((b) => b.querySelector("video")!.currentSrc)).toContain("aiforhr");
  await expect.poll(async () => (await sound(page)).time).toBeGreaterThan(20);
  // Nothing plays behind a test, which covers the whole screen.
  await page.getByRole("link", { name: "About this course" }).click();
  await expect(small(page)).toBeVisible();
  await page.evaluate((to) => (window as unknown as { next: { router: { push: (h: string) => void } } }).next.router.push(to), `${COURSE}/test/quiz-1`);
  await expect(page).toHaveURL(/quiz-1/);
  await expect(shell(page)).toHaveCount(0);
});

test("SMALL-005 on a computer: the button and the keyboard do it all", async ({ page }, info) => {
  test.skip(info.project.name !== "chromium", "Desktop Chromium");
  await playing(page);
  await page.keyboard.press("i");
  await expect(small(page)).toBeVisible();
  await unbroken(page);
  await info.attach("computer", { body: await page.screenshot(), contentType: "image/png" });
  // The page's own keys are the page's again.
  await page.locator("body").click({ position: { x: 640, y: 5 } });
  await page.keyboard.press("m");
  expect(await shell(page).evaluate((b) => b.querySelector("video")!.muted)).toBe(false);
  await page.getByRole("button", { name: "Play it here" }).click();
  await expect(small(page)).toHaveCount(0);
  await unbroken(page);
  await page.keyboard.press("i");
  await expect(small(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(small(page).getByRole("button", { name: "Pause" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(small(page)).toHaveCount(0);
});
