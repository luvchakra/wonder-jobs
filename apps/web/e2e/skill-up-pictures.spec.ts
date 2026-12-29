import { writeFileSync } from "node:fs";
import { test, type Page } from "@playwright/test";
import { openApp, type SampleOptions } from "./fixtures/sample";

/** Temporary: pictures and heights of Skill Up's page for one change. Removed before merging. */
const at = (h: number) => new Date(Date.UTC(2026, 11, 29, h)).toISOString();
const TAKING: SampleOptions["learning"] = {
  courseLessonsWatched: ["cloud-security-foundations/1.1", "cloud-security-foundations/1.2", "cloud-security-foundations/1.3", "iam-season-1/1.1", "iam-season-1/1.2", "ai-governance-foundations/1.1"],
  courseLastLessons: { "cloud-security-foundations": { lesson: "1.4", at: at(9) }, "iam-season-1": { lesson: "1.3", at: at(8) }, "ai-governance-foundations": { lesson: "1.2", at: at(7) } },
};
const PATH = { ...TAKING, learningPath: ["cloud-security-foundations", "iam-season-2", "quantum-computing-basics", "ai-governance-season-2", "iam-season-3"] };
const more = async (page: Page) => {
  await page.route("**/api/skill-up/certificates", (r) => r.fulfill({ json: { certificates: [{ code: "x1", slug: "iam-season-2", course: "IAM Season 2", name: "Sample", at: at(5), percent: 90 }] } }));
  await page.route("**/api/skill-up/shares", (r) => r.fulfill({ json: { received: ["cloud-security-season-2", "iam-season-2/1.2"], sent: [{ item: "iam-season-1", opened: 2 }] } }));
};
type Shot = { name: string; ui: 1 | 2 | 3; width: number; height?: number; learning?: SampleOptions["learning"]; empty?: boolean; extra?: boolean; path?: string };
const SHOTS: Shot[] = [
  { name: "taking", ui: 3, width: 390, learning: TAKING },
  { name: "none", ui: 3, width: 390, empty: true },
  { name: "all", ui: 3, width: 390, learning: PATH, extra: true },
  { name: "narrow", ui: 3, width: 320, learning: PATH },
  { name: "ui1", ui: 1, width: 390, learning: TAKING },
  { name: "ui2", ui: 2, width: 390, learning: TAKING },
  { name: "search", ui: 3, width: 390, learning: TAKING, path: "/app/skill-up?q=cloud&level=beginner" },
  { name: "tablet", ui: 3, width: 820, height: 1180, learning: PATH, extra: true },
  { name: "wide", ui: 3, width: 1366, height: 900, learning: PATH, extra: true },
  { name: "course", ui: 3, width: 390, path: "/app/skill-up/courses/iam-season-1" },
];
for (const s of SHOTS)
  test(`picture ${s.name}`, async ({ page }, info) => {
    test.skip(info.project.name !== "chromium", "One browser is enough");
    await page.setViewportSize({ width: s.width, height: s.height ?? 844 });
    await page.addInitScript((ui) => localStorage.setItem("wj.look.preview", String(ui)), s.ui);
    if (s.extra) await more(page);
    await openApp(page, s.path ?? "/app/skill-up", { learning: s.learning, empty: s.empty });
    await page.getByRole("heading", { level: 1 }).first().waitFor({ state: "attached" });
    await page.locator("main img").first().waitFor();
    await page.waitForLoadState("networkidle").catch(() => undefined);
    // Every lazy picture on the page is loaded first.
    await page.evaluate(async () => {
      for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(600);
    const facts = await page.evaluate(() => {
      const box = (e: Element) => {
        const r = e.getBoundingClientRect();
        return [r.left, r.top + window.scrollY, r.width, r.height].map((n) => Math.round(n * 10) / 10);
      };
      const seen = (e: Element) => e.getClientRects().length > 0 && !e.closest(".sr-only") && getComputedStyle(e).visibility !== "hidden";
      const main = document.querySelector("main")!;
      const name = (e: Element) => (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 26);
      const all = [...main.querySelectorAll("*")].filter(seen);
      const controls = all.filter((e) => e.matches("a,button,select,input"));
      const leaves = all.filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
      // Two pieces of text drawn over each other.
      const over: string[] = [];
      const near = leaves.slice(0, 220).map((e) => [e, e.getBoundingClientRect()] as const);
      for (let i = 0; i < near.length; i++)
        for (let j = i + 1; j < near.length; j++) {
          const [a, p] = near[i], [b, q] = near[j];
          if (a.contains(b) || b.contains(a) || a.tagName === "OPTION" || b.tagName === "OPTION") continue;
          if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) over.push(`${name(a)} x ${name(b)}`);
        }
      return {
        page: document.documentElement.scrollHeight,
        main: box(main),
        sideways: document.documentElement.scrollWidth - window.innerWidth,
        bottomBar: [...document.querySelectorAll("[data-bottom-bar]")].filter(seen).map(box),
        low: controls.filter((e) => e.getBoundingClientRect().height < 36).map((e) => [name(e), box(e)[3]]).slice(0, 8),
        cut: leaves.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline").map(name).slice(0, 12),
        over: over.slice(0, 10),
        sections: all.filter((e) => e.matches("section")).slice(0, 7).map((e) => [e.getAttribute("aria-label") ?? e.querySelector("h2")?.textContent?.slice(0, 26), ...box(e)]),
        first: all.filter((e) => e.matches("a,button,select,input,p,h2,img,li,section li a > span")).slice(0, 46).map((e) => [e.tagName[0], name(e), ...box(e)]),
      };
    });
    console.log(`\n::notice title=${s.name}::${JSON.stringify(facts)}`);
    writeFileSync(info.outputPath("facts.json"), JSON.stringify(facts));
    await page.screenshot({ path: info.outputPath("screen.png") });
    await page.screenshot({ path: info.outputPath("full.png"), fullPage: true });
  });
