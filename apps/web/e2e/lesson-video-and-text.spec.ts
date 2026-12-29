import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** A lesson with both a video and its text (WJ-1803): the video first, the text folded under it; the course's other lessons are to read. */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");

const COURSE = "/app/skill-up/courses/quantum-gates-and-entanglement";

test("the video plays first with the lesson's text under it, and the next lesson is to read", async ({ page }) => {
  const film = readFileSync(join(__dirname, "data", "lesson.webm"));
  await page.route("**/api/skill-up/courses/video**", (r) => r.fulfill({ json: { url: "/e2e-lesson.webm", captions: "WEBVTT\n\n00:00.000 --> 00:39.900\nA test caption.\n" } }));
  await page.route("**/api/skill-up/courses/audio**", (r) => r.fulfill({ path: join(__dirname, "data", "lesson-sound.webm"), contentType: "audio/webm" }));
  await page.route("**/e2e-lesson.webm**", (r) => {
    const [from, to] = (/bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? "") ?? ["", "0", ""]).slice(1);
    const end = to ? Math.min(Number(to), film.length - 1) : film.length - 1;
    return r.fulfill({ status: 206, body: film.subarray(Number(from), end + 1), headers: { "content-type": "video/webm", "accept-ranges": "bytes", "content-range": `bytes ${from}-${end}/${film.length}` } });
  });
  await openApp(page, `${COURSE}?learn=1`);
  const video = page.locator("#lesson video").first();
  await page.getByRole("button", { name: /^Play lesson 1\.1/ }).click();
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 30_000 }).toBeGreaterThan(0.3);

  // The text waits, folded, until it's asked for.
  const text = page.locator("details").filter({ hasText: "Read this lesson" });
  await expect(text).toHaveJSProperty("open", false);
  await text.locator("summary").first().click();
  await expect(text.getByRole("heading").first()).toBeVisible();
  await expect(text.locator("pre").first()).toBeVisible();

  // The next one has no video and looks like any lesson to read.
  await page.getByRole("region", { name: "Course content" }).getByRole("button", { name: /Rotation gates|1\.2/ }).first().click();
  await expect(page).toHaveURL(/lesson=1\.2|learn=1/);
  await expect(page.locator("#lesson video")).toHaveCount(0);
  await expect(page.locator("#lesson pre").first()).toBeVisible();
  await expect(page.locator("details").filter({ hasText: "Read this lesson" })).toHaveCount(0);
});

test("the course's own page says it has video and reading", async ({ page }) => {
  await openApp(page, COURSE);
  await expect(page.getByText("6 min of on-demand video")).toBeVisible();
  await expect(page.getByText(/ of reading$/)).toBeVisible();
  await expect(page.getByText(/The narration is computer-generated/)).toBeVisible();
});
