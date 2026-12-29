import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

/** A course video's shared link, opened by someone without an account (WJ-1807): a real course, a small test video. */
const LINK = "/s/skillup/ai-for-hr--1-2";
const film = readFileSync(join(__dirname, "data", "lesson.webm"));

async function open(page: Page, path = LINK) {
  await page.route("**/api/skill-up/courses/video**", (r) => r.fulfill({ json: { url: "/e2e-lesson.webm", captions: "WEBVTT\n\n00:00.000 --> 00:39.900\nA test caption.\n" } }));
  await page.route("**/e2e-lesson.webm**", (r) => {
    const [from, to] = (/bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? "") ?? ["", "0", ""]).slice(1);
    const end = to ? Math.min(Number(to), film.length - 1) : film.length - 1;
    return r.fulfill({ status: 206, body: film.subarray(Number(from), end + 1), headers: { "content-type": "video/webm", "accept-ranges": "bytes", "content-range": `bytes ${from}-${end}/${film.length}` } });
  });
  await page.goto(path);
}
const video = (page: Page) => page.locator("#lesson video").evaluate((v: HTMLVideoElement) => ({ time: v.currentTime, paused: v.paused, muted: v.muted }));

test.describe("a shared video without an account", () => {
  test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Its video is the test's own");
  test.beforeEach(({}, info) => info.skip(!["chromium", "Mobile Chrome"].includes(info.project.name), "Chromium, with the test video"));

  test("SHARED-001 the video is first, starts by itself, and gets its sound with one tap", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (r) => r.url().includes("/api/") && calls.push(new URL(r.url()).pathname));
    await open(page);
    await expect.poll(async () => (await video(page)).time, { timeout: 30_000 }).toBeGreaterThan(0.3);
    expect((await page.locator("#lesson").boundingBox())!.y).toBeLessThan(80);
    const sound = page.getByRole("button", { name: "Tap for sound" });
    if ((await video(page)).muted) {
      await expect(page.getByText("A test caption.")).toBeVisible();
      await sound.click();
    }
    await expect(sound).toHaveCount(0);
    await expect.poll(() => video(page)).toMatchObject({ muted: false, paused: false });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Nothing of the visit is counted as learning, and the sound file is for members.
    await page.waitForTimeout(1000);
    expect(calls.filter((c) => /activity|audio|shares|state/.test(c))).toEqual([]);
  });

  test("SHARED-002 anything else asks to sign in or sign up, and closing it goes on with the video", async ({ page }) => {
    await open(page);
    await expect.poll(async () => (await video(page)).time, { timeout: 30_000 }).toBeGreaterThan(0.3);
    const sound = page.getByRole("button", { name: "Tap for sound" });
    if (await sound.count()) await sound.click();
    const ask = page.getByRole("dialog", { name: "Create an account to continue" });
    const list = page.getByRole("listitem");
    await list.getByRole("button", { name: /^1\.1 / }).click();
    await expect(ask).toBeVisible();
    await expect.poll(async () => (await video(page)).paused).toBe(true);
    await page.keyboard.press("Escape");
    await expect(ask).toBeHidden();
    await expect.poll(async () => (await video(page)).paused).toBe(false);
    for (const name of ["WonderWorks home", "See the course"]) {
      await page.getByRole("button", { name }).click();
      await expect(ask).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(ask).toBeHidden();
    }
    for (const name of ["Share this lesson", "Audio only", "Next lesson"]) {
      await page.keyboard.press("k"); // Shows the controls on a phone too.
      await page.locator("#lesson").getByRole("button", { name, exact: true }).click();
      await expect(ask).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(ask).toBeHidden();
    }
    // The lesson pressed is where signing in leads.
    await list.getByRole("button", { name: /^1\.1 / }).click();
    await ask.getByRole("button", { name: /sign in$/ }).click();
    await page.waitForURL(/\/sign-in\?/);
    expect(new URL(page.url()).searchParams.get("next")).toBe("/app/skill-up/courses/ai-for-hr?lesson=1.1&play=1");
  });

  test("SHARED-003 a link sent before, with its code and tags, opens the same video at its moment", async ({ page }) => {
    await open(page, `${LINK}?t=12&r=l4g72vzo&utm_source=share&utm_medium=member&utm_campaign=video`);
    await expect.poll(async () => (await video(page)).time, { timeout: 30_000 }).toBeGreaterThan(11.5);
    await expect(page.locator("#lesson video")).toHaveAttribute("aria-label", /^1\.2 /);
  });

  test("SHARED-004 a course's own link, and the notices, stay as they were", async ({ page }) => {
    await open(page, "/s/skillup/ai-for-hr");
    await expect(page.locator("video")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Watch free/ })).toBeVisible();
    await open(page);
    await expect(page.getByRole("list", { name: "Legal" }).getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
  });
});
