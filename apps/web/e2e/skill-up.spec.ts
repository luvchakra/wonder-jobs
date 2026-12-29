import { expect, test, type Locator } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/** Skill Up's page on a phone is compact (WJ-1793), and stays easy to tap. */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");

const learning = {
  courseLessonsWatched: ["cloud-security-foundations/1.1", "iam-season-1/1.1", "ai-governance-foundations/1.1"],
  courseLastLessons: {
    "cloud-security-foundations": { lesson: "1.2", at: "2026-12-29T09:00:00.000Z" },
    "iam-season-1": { lesson: "1.2", at: "2026-12-29T08:00:00.000Z" },
    "ai-governance-foundations": { lesson: "1.2", at: "2026-12-29T07:00:00.000Z" },
  },
};

for (const ui of [1, 3])
  test(`SKILL-UP-001 on a phone every course being taken is on the first screen, lined up and easy to tap (UI ${ui})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    await openApp(page, "/app/skill-up", { learning });
    const card = page.getByRole("region", { name: "Courses I'm taking" });
    await expect(card.getByRole("link")).toHaveCount(3);
    const box = async (l: Locator) => (await l.boundingBox())!;
    const middle = async (l: Locator) => box(l).then((b) => b.y + b.height / 2);

    // In the third UI the title is in the bar at the top, so its line of help stands alone beside the button.
    if (ui === 3) expect(Math.abs((await middle(page.getByRole("link", { name: "Request a course", exact: true }))) - (await middle(page.getByText("Free courses, in short lessons."))))).toBeLessThanOrEqual(2);
    const bottom = await box(page.locator("[data-bottom-bar]").filter({ visible: true }));
    const taking = await box(card);
    expect(taking.y + taking.height).toBeLessThanOrEqual(bottom.y);
    for (const c of await page.locator("main").locator("a, button, select").filter({ visible: true }).all()) expect((await box(c)).height, (await c.textContent()) ?? "").toBeGreaterThanOrEqual(36);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

/** How a piece of text is set: everything a reader could see differ. */
const look = (l: Locator) =>
  l.first().evaluate((e) => {
    const c = getComputedStyle(e);
    const { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color } = c;
    return { fontFamily, fontSize, fontWeight, lineHeight, letterSpacing, color };
  });

// Owner, 2026-12-29: "The fonts for the skill up page should actually match with what you have in the find page."
for (const [ui, width] of [[1, 390], [3, 390], [3, 1280]] as const)
  test(`SKILL-UP-002 its text is set as Find's is (UI ${ui}, ${width} wide)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    await openApp(page, "/app/jobs", { learning });
    const main = page.locator("main");
    const card = main.getByRole("article").first();
    await expect(card.getByRole("heading")).toBeVisible();
    const find = {
      pill: await look(main.locator("button.wj-pill:not([title=Refine])").filter({ visible: true })),
      line: await look(main.locator("p").filter({ hasText: /^Showing / })),
      title: await look(card.getByRole("heading")),
      facts: await look(card.locator("h3 + p")),
    };
    // Full-time jobs have a line to press where every other kind of Find has the search box.
    await page.goto("/app/m/teaching");
    const box = await look(main.locator("input[enterkeyhint=search]"));

    await page.goto("/app/skill-up");
    const taking = page.getByRole("region", { name: "Courses I'm taking" });
    await expect(taking).toBeVisible();
    const skillUp = {
      box: await look(page.getByRole("searchbox", { name: "Search courses and lessons" })),
      pill: await look(page.getByRole("button", { name: "My courses", exact: true })),
      line: await look(page.getByText("Free courses, in short lessons.")),
      title: await look(taking.getByText("Cloud Security Foundations")),
      facts: await look(taking.getByText(/^Lesson 1\.2/)),
    };
    expect(skillUp).toEqual({ box, ...find });
    // Every heading and course title down the page is set as a listing's title, and every card's words as a listing's.
    for (const h of await main.locator("h2").filter({ visible: true }).all()) expect(await look(h), (await h.textContent()) ?? "").toEqual(find.title);
    const rail = page.getByRole("region", { name: "Identity" }).getByRole("listitem").first();
    expect(await look(rail.getByText("IAM Season 1", { exact: true }))).toEqual(find.title);
  });

// Owner, 2026-12-29: "When user clicks in the search box and it is empty … Show the last 5 … like you are showing it for find jobs."
for (const ui of [1, 3])
  test(`SKILL-UP-003 a tap in the empty search box lists the last five searches (UI ${ui})`, async ({ page }) => {
    await page.setViewportSize({ width: 412, height: 870 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    await openApp(page, "/app/skill-up", { learning: { ...learning, recentCourseSearches: ["cloud security", "excel", "iam", "ai governance", "python"] } });
    const box = page.getByRole("searchbox", { name: "Search courses and lessons" });
    const list = page.getByRole("list", { name: "Recent searches" });
    const items = list.getByRole("button", { name: /^(?!Remove)/ });
    await expect(list).toBeHidden();
    await box.click();
    await expect(items).toHaveText(["cloud security", "excel", "iam", "ai governance", "python"]);
    // A phone's keyboard takes about the bottom 310 pixels.
    const at = (await list.boundingBox())!;
    expect(at.y + at.height).toBeLessThanOrEqual(870 - 310);

    // One is removed without the list closing.
    await list.getByRole("button", { name: "Remove “python” from recent searches" }).click();
    await expect(items).toHaveCount(4);
    await expect(box).toBeFocused();

    // A tap runs one, closes the keyboard and puts it first.
    await items.filter({ hasText: "iam" }).click();
    await expect(box).toHaveValue("iam");
    await expect(box).not.toBeFocused();
    await expect(list).toBeHidden();
    await expect(page.getByRole("status").filter({ hasText: "for “iam”" })).toBeVisible();

    // Typed words narrow the list; half-typed ones are never kept, Enter keeps them.
    await page.getByRole("button", { name: "Clear the search" }).click();
    await box.click();
    await expect(items).toHaveText(["iam", "cloud security", "excel", "ai governance"]);
    await box.fill("gov");
    await expect(items).toHaveText(["ai governance"]);
    await box.fill("identity");
    await expect(list).toBeHidden();
    await box.press("Enter");
    await expect(box).not.toBeFocused();
    await box.fill("");
    await expect(items).toHaveText(["identity", "iam", "cloud security", "excel", "ai governance"]);

    // By keyboard: Tab goes into the list, Escape closes it and comes back to the box.
    await page.keyboard.press("Tab");
    await expect(items.first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(list).toBeHidden();
    await expect(box).toBeFocused();

    // Opening a course a search found keeps its words, and they are there after a reload.
    await box.fill("cloud");
    await page.getByRole("region", { name: "Courses found" }).getByRole("link").first().click();
    await page.waitForURL(/skill-up\/courses\//);
    await page.goto("/app/skill-up");
    await box.click();
    await expect(items.first()).toHaveText("cloud");
    await expect(items).toHaveCount(5);
  });

test("SKILL-UP-004 with no earlier searches a tap in the search box shows no list", async ({ page }) => {
  await openApp(page, "/app/skill-up", { learning });
  await page.getByRole("searchbox", { name: "Search courses and lessons" }).click();
  await expect(page.getByRole("list", { name: "Recent searches" })).toHaveCount(0);
});

// Owner, 2026-12-29: "Make these clickable so the user can directly go to these courses." (the headings over the rows)
for (const ui of [1, 3])
  test(`SKILL-UP-005 a row's heading opens that subject's courses, and Back returns to the row (UI ${ui})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    await openApp(page, "/app/skill-up", { learning });
    const heading = (name: string) => page.getByRole("heading", { name, exact: true }).getByRole("link");
    const found = page.getByRole("region", { name: "Courses found" });
    const top = async (l: Locator) => (await l.boundingBox())!.y;

    // Every subject's heading is a link a thumb can't miss; those that aren't a subject stay as they were.
    const links = page.locator("main h2").getByRole("link");
    await expect(links.first()).toBeVisible();
    for (const l of await links.all()) {
      const b = (await l.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.width).toBeGreaterThanOrEqual(300);
    }
    await expect(page.getByRole("heading", { name: "Courses I'm taking" }).getByRole("link")).toHaveCount(0);

    // Leadership has no topic of its own; Design's courses are exactly one topic's.
    for (const [name, topic] of [["Leadership", null], ["Design", "UX and product design"]] as const) {
      const row = page.getByRole("region", { name, exact: true });
      await heading(name).scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, 120));
      const cards = await row.getByRole("listitem").count();
      const was = await top(heading(name));
      await heading(name).click();
      await expect(page).toHaveURL(new RegExp(`subject=${name}$`));
      const line = found.getByRole("status");
      await expect(line).toHaveText(`${cards} courses in ${name}`);
      await expect(line).toBeInViewport();
      await expect(line).toBeFocused();
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(found.getByRole("listitem")).toHaveCount(cards);
      await expect(page.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "false");
      if (topic) await expect(page.getByRole("button", { name: topic })).toHaveAttribute("aria-pressed", "true");
      if (topic) await expect(page.getByRole("button", { name: topic })).toBeInViewport({ ratio: 1 });

      // A refresh keeps it, and so does coming back from one of its courses.
      await page.reload();
      await expect(line).toHaveText(`${cards} courses in ${name}`);
      await page.goBack();
      await expect(heading(name)).toBeInViewport();
      await expect.poll(async () => Math.abs((await top(heading(name))) - was)).toBeLessThanOrEqual(4);
      await heading(name).click();
      await expect(line).toHaveText(`${cards} courses in ${name}`);
      await found.getByRole("link").filter({ hasText: "lessons" }).first().click();
      await page.waitForURL(/skill-up\/courses\//);
      await page.goBack();
      await expect(line).toHaveText(`${cards} courses in ${name}`);
      // What was chosen within the subject goes with it.
      await page.getByRole("combobox", { name: "Level" }).filter({ visible: true }).selectOption("beginner");
      await expect(page).toHaveURL(/level=beginner/);
      await page.goBack();
      await expect(heading(name)).toBeInViewport();
      await expect(page).toHaveURL(/skill-up$/);
      await expect.poll(async () => Math.abs((await top(heading(name))) - was)).toBeLessThanOrEqual(4);
    }

    // Another topic, or all of them, leaves the subject.
    await heading("Leadership").click();
    await page.getByRole("button", { name: "Cloud", exact: true }).click();
    await expect(page).toHaveURL(/skill-up\?topic=cloud$/);
    await expect(found.getByRole("status")).not.toContainText("Leadership");
    await page.getByRole("button", { name: "Show all courses" }).click();
    await expect(page).toHaveURL(/skill-up$/);
    // By keyboard.
    await heading("Design").focus();
    await page.keyboard.press("Enter");
    await expect(found.getByRole("status")).toHaveText(/courses in Design$/);
    await page.goBack();
    await expect(heading("Design")).toBeFocused();
  });

// Owner, 2026-12-29: "I can't find the video even if I search with the full name."
for (const [ui, width] of [[1, 390], [3, 390], [3, 1280]] as const)
  test(`SKILL-UP-006 a video is found by its name, and a tap opens that lesson playing (UI ${ui}, ${width} wide)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript((v) => localStorage.setItem("wj.look.preview", v), String(ui));
    // They left this course on another lesson: the search still opens the one that was tapped.
    await openApp(page, "/app/skill-up", { learning: { ...learning, courseLastLessons: { "quantum-gates-and-entanglement": { lesson: "2.1", at: "2026-12-29T09:00:00.000Z" } } } });
    const box = page.getByRole("searchbox", { name: "Search courses and lessons" });
    await box.fill("the phase gate");
    const found = page.getByRole("region", { name: "Courses found" });
    await expect(found.getByRole("status")).toHaveText("1 video and 1 course for “the phase gate”");
    const first = found.getByRole("link").first();
    await expect(first).toContainText("The phase gates");
    await expect(first).toContainText("Quantum Gates and Entanglement");
    await expect(first).toContainText(/Play video · \d+:\d\d/);
    // The row is on the first screen, above the course's card.
    const row = (await first.boundingBox())!;
    expect(row.y + row.height).toBeLessThan((await found.getByRole("list", { name: "Courses" }).boundingBox())!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    const asked = page.waitForRequest(/\/api\/skill-up\/courses\/video\?course=quantum-gates-and-entanglement&lesson=1\.1/);
    await first.click();
    await asked;
    await expect(page.getByRole("heading", { name: "1.1 The phase gates" })).toBeVisible();
    // Back shows the same results, and the words are kept among the last searches.
    await page.goBack();
    await expect(box).toHaveValue("the phase gate");
    await expect(first).toContainText("The phase gates");
    await page.getByRole("button", { name: "Clear the search" }).click();
    await box.click();
    await expect(page.getByRole("list", { name: "Recent searches" }).getByRole("button").first()).toHaveText("the phase gate");
  });

test("SKILL-UP-007 a lesson to read says so, courses lead for a subject, and a search with no exact match offers the closest", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page, "/app/skill-up", { learning });
  const box = page.getByRole("searchbox", { name: "Search courses and lessons" });
  const found = page.getByRole("region", { name: "Courses found" });
  await box.fill("rotation gates");
  await expect(found.getByRole("link").first()).toContainText(/Rotation gates.*To read · \d+ min/);
  await box.fill("python");
  await expect(found.getByRole("link").first()).toContainText("Python for Data Analysis Season 1");
  await expect(found.getByRole("region", { name: "Videos" })).toBeVisible();
  await box.fill("saml pickle");
  await expect(found.getByRole("status")).toHaveText("Nothing matches all of “saml pickle”. The closest:");
  await expect(found.getByRole("link", { name: "Request this course" })).toHaveAttribute("href", "/app/skill-up/request?topic=saml%20pickle");
  await box.fill("plumber");
  await expect(page.getByText("No course or lesson matches")).toBeVisible();
});
