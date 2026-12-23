import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { COMMITMENTS, SKILLS } from "../src/modules/cofounders/domain";
import { supabaseConfigured } from "./fixtures/auth";
import { openApp } from "./fixtures/sample";

/**
 * Every module's main journey, through its real pages, between two accounts: an owner posts a listing and opens it; a
 * member finds it by its words, saves it, sees it in Saved and responds; the member's Pipeline and the owner's side both
 * show the response. Jobs' own journeys are in golden-journeys, outcome-journeys and jobs-apply.
 *
 * Runs in the nightly's local part, whose server keeps everything in memory: nothing is written to a real database, and
 * accounts are cookies (fixtures/sample.ts).
 */

const DAY = 86_400_000;
const day = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const ABOUT = "Work with a small team on real problems, with a mentor every week. You will learn how a product is planned, built, tested and shipped to people who use it every day.";

async function resume() {
  const doc = await PDFDocument.create();
  doc.addPage().drawText("Alex Morgan. Python, robotics, physics.");
  return { name: "alex.pdf", mimeType: "application/pdf", buffer: Buffer.from(await doc.save()) };
}

interface Journey {
  module: string;
  title: string;
  /** Fills the owner's form, up to Save as draft. */
  post: (form: Locator, title: string) => Promise<void>;
  /** What the member fills in on their module's profile first, when responding needs it. */
  profile?: (page: Page) => Promise<void>;
  /** The listing's button, and what the response asks for. */
  respond: string;
  answer: (form: Locator) => Promise<void>;
  send: string;
  /** The owner's tab that lists responses. */
  ownerTab: string;
}

const JOURNEYS: Journey[] = [
  {
    module: "internships",
    title: "Robotics intern",
    post: async (f, title) => {
      await f.getByLabel("Title").fill(title);
      await f.getByLabel("What the intern will do and learn").fill(ABOUT);
      await f.getByLabel("Remote, hybrid or on-site").selectOption({ label: "Remote" });
      await f.getByLabel("Country").selectOption({ label: "India" });
      await f.getByLabel("Part or full time").selectOption({ label: "Full time" });
      await f.getByLabel("Duration").selectOption({ label: "3 months" });
      await f.getByLabel("Stipend a month").fill("15000");
      await f.getByLabel("Starts on").fill(day(30));
      await f.getByLabel("Apply by").fill(day(20));
      await f.getByLabel("Skills").fill("Python, ROS");
    },
    respond: "Apply",
    answer: async (f) => {
      await f.getByLabel("College").fill("COEP");
      await f.getByLabel("Course").fill("B.Tech Robotics");
      await f.getByLabel("Graduation year").fill(String(new Date().getFullYear() + 1));
      await f.getByLabel("Available from").fill(day(30));
      await f.getByLabel("Available to").fill(day(130));
      await f.locator("input[type=file]").setInputFiles(await resume());
    },
    send: "Send application",
    ownerTab: "Applications",
  },
  {
    module: "teaching",
    title: "Physics teacher",
    post: async (f, title) => {
      await f.getByLabel("Title").fill(title);
      await f.getByLabel("What and whom the teacher will teach").fill(ABOUT);
      await f.getByLabel("Subject").fill("Physics");
      await f.getByLabel("Hours").selectOption({ label: "Full time" });
      await f.getByLabel("Online, hybrid or on-site").selectOption({ label: "On-site" });
      await f.getByLabel("Where").fill("Pune");
      await f.getByLabel("Country").selectOption({ label: "India" });
      await f.getByRole("button", { name: /^Secondary/ }).click();
    },
    profile: async (page) => {
      await page.goto("/app/m/teaching/you/profile");
      const main = page.locator("#main");
      await main.getByLabel("Subjects you teach").fill("Physics");
      await main.getByRole("button", { name: /^Secondary/ }).click();
      await main.locator("button[type=submit]").click();
      await expect(page.getByText("Couldn't").first()).toBeHidden();
    },
    respond: "Apply",
    answer: async (f) => {
      await expect(f.getByLabel("Subjects you teach")).toHaveValue("Physics");
      await f.locator("input[type=file]").setInputFiles(await resume());
    },
    send: "Send application",
    ownerTab: "Applications",
  },
  {
    module: "services",
    title: "Kitchen plumbing repairs",
    post: async (f, title) => {
      await f.getByLabel("Title").fill(title);
      await f.getByLabel("What's included and how you work").fill(ABOUT);
      await f.getByLabel("Trade").selectOption({ label: "Plumbing" });
      await f.getByLabel("City").fill("Pune");
      await f.getByLabel("Country").selectOption({ label: "India" });
      await f.getByLabel("Areas or pin codes you serve").fill("411001");
      await f.getByLabel("How you charge").selectOption({ label: "Fixed price" });
      await f.getByLabel("Price from").fill("500");
    },
    respond: "Request a quote",
    answer: async (f) => {
      await f.getByLabel("What needs doing").fill("Two kitchen taps leak and need new washers.");
      await f.getByLabel("Area or pin code").fill("411001");
      await f.getByLabel("Day").fill(day(3));
      await f.getByRole("button", { name: /^Morning/ }).click();
    },
    send: "Request a quote",
    ownerTab: "Requests",
  },
  {
    module: "therapists",
    title: "Calm conversations about work",
    post: async (f, title) => {
      await f.getByLabel("Headline").fill(title);
      await f.getByLabel("How you work, in your words").fill(ABOUT);
      await f.getByRole("button", { name: "Online", exact: true }).click();
      await f.getByRole("button", { name: "English" }).click();
      await f.getByRole("button", { name: "Career & work" }).click();
      await f.getByLabel("Fee from").fill("1000");
      await f.getByLabel("Session length in minutes").fill("50");
    },
    respond: "Request a session",
    answer: async (f) => {
      await f.getByLabel("Day").fill(day(3));
      await f.getByRole("button", { name: /^Morning/ }).click();
    },
    send: "Request a session",
    ownerTab: "Requests",
  },
  {
    module: "events",
    title: "Pottery evening",
    post: async (f, title) => {
      await f.getByLabel("Name", { exact: true }).fill(title);
      await f.getByLabel("What it is").fill(ABOUT);
      await f.getByLabel("Starts (India time)").fill(`${day(10)}T18:00`);
      await f.getByRole("button", { name: "Online", exact: true }).click();
      await f.getByLabel("Seats").fill("1");
      await f.getByRole("button", { name: "Workshop" }).click();
    },
    respond: "RSVP",
    answer: async () => undefined,
    send: "RSVP",
    ownerTab: "Attendees",
  },
  {
    module: "scholarships",
    title: "Bright minds scholarship",
    post: async (f, title) => {
      await f.getByLabel("Title").fill(title);
      await f.getByLabel("Who it's for and what it gives").fill(ABOUT);
      await f.getByLabel("Undergraduate").check();
      await f.getByLabel("Last day to apply").fill(day(25));
      await f.getByLabel(/^Official link/).fill("https://example.org/bright-minds");
      await f.getByLabel("Provider").selectOption({ label: "Foundation" });
      await f.getByLabel("Award amount").fill("50000");
      await f.getByLabel("Paid", { exact: true }).selectOption({ label: "One-time" });
      await f.getByLabel(/^Applying is free/).check();
    },
    respond: "Apply",
    answer: async (f) => {
      await f.getByLabel("Level").selectOption({ label: "Undergraduate" });
      await f.getByLabel("Course or field").fill("Physics");
      await f.getByLabel("School or college").fill("COEP");
    },
    send: "Send application",
    ownerTab: "Applications",
  },
];

/** A fresh account in its own browser, with anything the page throws or the server fails on collected. */
async function person(browser: Browser, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const faults: string[] = [];
  page.on("pageerror", (e) => faults.push(String(e)));
  page.on("response", (r) => r.status() >= 500 && faults.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await openApp(page, path);
  return { page, faults, close: () => context.close() };
}

/** Presses `name`; where the automation setting is "Ask me", the app shows what will be sent first and it's pressed again. */
async function sendAndConfirm(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name, exact: true }).click();
  await expect(async () => {
    if (await dialog.isVisible()) {
      const confirm = dialog.getByRole("button", { name: /^(RSVP|Send|Yes)/ }).last();
      if (await confirm.isEnabled({ timeout: 500 })) await confirm.click({ timeout: 1_000 });
    }
    await expect(dialog).toBeHidden({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

/** A word of its own per attempt, so a retry never finds the listing an earlier one left open. */
const ownWord = () => Array.from({ length: 8 }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");

/** Presses a button that reaches someone; where the setting is "Ask me", what goes is shown first and Send is pressed. */
async function act(page: Page, label: string) {
  await page.getByRole("button", { name: label, exact: true }).click();
  const check = page.getByRole("group", { name: `Check before you ${label.toLowerCase()}` });
  await expect(async () => {
    if (await check.isVisible()) await check.getByRole("button", { name: "Send" }).click({ timeout: 1_000 });
    await expect(page.getByRole("button", { name: label, exact: true }).or(check)).toHaveCount(0, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

async function search(page: Page, module: string, words: string) {
  await page.goto(`/app/m/${module}`);
  await page.locator("#main").getByRole("textbox", { name: /^Search / }).fill(words);
  await page.locator("#main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator("#main").getByText(/^Searched \d+ of \d+ sources for/).first()).toBeVisible({ timeout: 40_000 });
}

test.describe("Modules: post, find, save, respond", () => {
  test.beforeEach(({}, info) => {
    info.skip(info.project.name !== "chromium", "The journey is the same on a phone; pages.spec.ts opens every page there");
    info.skip(supabaseConfigured() || !!process.env.PLAYWRIGHT_BASE_URL, "Local part only: accounts are cookies and data is in memory");
  });

  for (const j of JOURNEYS) {
    test(`MOD-${j.module} an owner's listing reaches a member, and their response reaches the owner`, async ({ browser }) => {
      const title = `${j.title} ${ownWord()}`;
      const company = `Orbit ${j.module}`;
      const owner = await person(browser, `/app/m/${j.module}/company`);
      const main = owner.page.locator("#main");
      await main.getByLabel("Name").fill(company);
      await main.getByRole("button", { name: "Set up", exact: true }).click();
      await expect(main.getByRole("heading", { name: company, level: 1 })).toBeVisible();
      await main.getByRole("button", { name: /^(Post an?|List an?|List yourself)/ }).click();
      const form = owner.page.getByRole("dialog");
      await j.post(form, title);
      await form.getByRole("button", { name: "Save as draft" }).click();
      await expect(form).toBeHidden();

      // A draft is nobody else's to find.
      const member = await person(browser, `/app/m/${j.module}`);
      const { page } = member;
      await j.profile?.(page);
      const find = () => search(page, j.module, title);
      const card = page.locator("#main").getByRole("link", { name: title, exact: true });
      await find();
      await expect(card).toHaveCount(0);

      await main.getByRole("button", { name: "Open", exact: true }).click();
      await expect(main.getByRole("button", { name: "Close", exact: true })).toBeVisible();
      await find();
      await card.first().click();
      await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
      // Events open their RSVP over the page from a card; every other listing opens on its own.
      const response = page.getByRole("dialog");
      if (await response.isVisible()) await response.getByRole("button", { name: "Close" }).click();

      await page.getByRole("button", { name: "Save", exact: true }).first().click();
      await expect(page.getByRole("button", { name: "Saved", exact: true }).first()).toBeVisible();

      await page.locator("#main").getByRole("button", { name: j.respond, exact: true }).first().click();
      await expect(response.getByLabel("Your name")).toHaveValue("Alex Morgan");
      await j.answer(response);
      await sendAndConfirm(page, j.send);

      await page.goto(`/app/m/${j.module}/pipeline`);
      await expect(page.locator("#main").getByText(title).first()).toBeVisible();
      await page.goto(`/app/m/${j.module}/saved`);
      await expect(page.getByRole("heading", { name: "Saved", level: 1 })).toBeVisible();
      const hide = page.getByLabel("Hide Pipeline");
      if (await hide.isChecked()) await hide.uncheck();
      await expect(card.first()).toBeVisible();

      await owner.page.reload();
      await main.getByRole("tab", { name: new RegExp(`^${j.ownerTab}`) }).click();
      await expect(main.getByText("Alex Morgan").first()).toBeVisible();

      expect([...owner.faults, ...member.faults]).toEqual([]);
      await owner.close();
      await member.close();
    });
  }

  test("MOD-marketplace a seller's item reaches a buyer, and their messages reach each other", async ({ browser }) => {
    const title = `Wooden bookshelf ${ownWord()}`;
    const seller = await person(browser, "/app/m/marketplace/company");
    const main = seller.page.locator("#main");
    await main.getByRole("button", { name: "Sell something" }).click();
    await main.getByLabel("Title").fill(title);
    await main.getByLabel("Description").fill("Solid sheesham wood, five shelves, two years old. Selling because we are moving to a smaller flat.");
    await main.getByLabel("Category").selectOption({ label: "Furniture" });
    await main.getByRole("button", { name: "Used", exact: true }).click();
    await main.getByLabel("Price (₹)").fill("1500");
    await main.getByLabel("Area").fill("Pune");
    await main.getByLabel("Country").selectOption({ label: "India" });
    // Any real picture will do: this page's own.
    await main.locator("input[type=file]").setInputFiles({ name: "shelf.png", mimeType: "image/png", buffer: await seller.page.screenshot() });
    await expect(main.getByRole("button", { name: "Remove photo" })).toBeVisible();
    await main.getByRole("button", { name: "Save", exact: true }).click();
    await act(seller.page, "Publish");

    const buyer = await person(browser, "/app/m/marketplace");
    await search(buyer.page, "marketplace", title);
    await buyer.page.locator("#main").getByRole("link", { name: title, exact: true }).first().click();
    await buyer.page.getByLabel(/^Message /).fill("Is it still available this weekend?");
    await act(buyer.page, "Message the seller");

    await seller.page.goto("/app/m/marketplace/pipeline");
    await main.getByRole("link", { name: new RegExp(title) }).first().click();
    await expect(main.getByText("Is it still available this weekend?")).toBeVisible();
    await main.getByLabel("Your message").fill("Yes, come and see it on Saturday.");
    await main.getByRole("button", { name: "Send", exact: true }).click();
    await expect(main.getByText("Yes, come and see it on Saturday.")).toBeVisible();

    await buyer.page.goto("/app/m/marketplace/pipeline");
    await buyer.page.locator("#main").getByRole("link", { name: new RegExp(title) }).first().click();
    await expect(buyer.page.getByText("Yes, come and see it on Saturday.")).toBeVisible();
    expect([...seller.faults, ...buyer.faults]).toEqual([]);
    await seller.close();
    await buyer.close();
  });

  test("MOD-cofounders a founder is found by their headline only, and both see each other once they agree", async ({ browser }) => {
    const headline = `Backend engineer ${ownWord()}`;
    const profile = async (page: Page, name: string, head: string) => {
      const main = page.locator("#main");
      await main.getByLabel("Your name").fill(name);
      await main.getByLabel("Headline", { exact: true }).fill(head);
      await main.getByText("Tech", { exact: true }).click();
      await main.getByRole("button", { name: SKILLS[0], exact: true }).click();
      await main.getByText(COMMITMENTS[0], { exact: true }).click();
      await main.getByRole("switch", { name: "Let people find me" }).click();
      await main.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByText("You can be found, showing only what you chose.")).toBeVisible();
    };
    const founder = await person(browser, "/app/m/cofounders/you/profile");
    await profile(founder.page, "Priya Raman", headline);
    const other = await person(browser, "/app/m/cofounders/you/profile");
    await profile(other.page, "Sam Okoro", `Designer ${ownWord()}`);

    await search(other.page, "cofounders", headline);
    await other.page.locator("#main").getByRole("link", { name: headline, exact: true }).first().click();
    await expect(other.page.getByRole("heading", { name: headline, level: 1 })).toBeVisible();
    // Their name stays hidden until both agree.
    await expect(other.page.getByText("Priya Raman")).toHaveCount(0);
    await act(other.page, "Connect");

    const main = founder.page.locator("#main");
    await founder.page.goto("/app/m/cofounders/pipeline");
    await main.getByRole("link", { name: /Designer/ }).first().click();
    await act(founder.page, "Accept");
    await expect(main.getByText("Sam Okoro").first()).toBeVisible();
    await other.page.goto("/app/m/cofounders/pipeline");
    await other.page.locator("#main").getByRole("link", { name: new RegExp(headline) }).first().click();
    await expect(other.page.locator("#main").getByText("Priya Raman").first()).toBeVisible();
    expect([...founder.faults, ...other.faults]).toEqual([]);
    await founder.close();
    await other.close();
  });
});
