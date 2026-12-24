import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./fixtures/sample";

/**
 * Hands on, on a Skill Up course's page (WJ-1200): empty on most courses, the Bloch sphere playground on Quantum Gates
 * and Entanglement. Reads the words and odds, not the 3D picture, so it holds on a machine without WebGL.
 */
test.skip(!!process.env.PLAYWRIGHT_BASE_URL, "Uses the sample candidate, which only a local server has.");

const handsOn = (page: Page) => page.locator("#hands-on");
const press = (page: Page, name: string) => handsOn(page).getByRole("button", { name, exact: true }).click();
/** Every possible result with its share, once the circuit has finished playing. */
const odds = async (page: Page) =>
  (await handsOn(page).getByLabel("Measurement odds").getByRole("listitem").allInnerTexts()).map((t) => t.split("\n").filter(Boolean).slice(0, 2).join(" "));

async function playground(page: Page) {
  await openApp(page, "/app/skill-up/courses/quantum-gates-and-entanglement?learn=1");
  await handsOn(page).scrollIntoViewIfNeeded();
  await expect(handsOn(page).getByRole("group", { name: /^Ball for q0/ })).toBeVisible({ timeout: 30_000 });
}

test("a course with nothing to try says so", async ({ page }) => {
  await openApp(page, "/app/skill-up/courses/quantum-computing-basics?learn=1");
  await expect(handsOn(page).getByRole("heading", { name: "Hands on" })).toBeVisible();
  await expect(handsOn(page)).toContainText("Nothing here yet.");
});

test("the circuits to try give their odds, and say what is entangled", async ({ page }) => {
  await playground(page);
  await press(page, "Bell state");
  await expect.poll(() => odds(page), { timeout: 15_000 }).toEqual(["|00⟩ 50%", "|01⟩ 0%", "|10⟩ 0%", "|11⟩ 50%"]);
  await expect(handsOn(page)).toContainText("Entangled: the qubits can't be described one by one.");
  await press(page, "Not entangled");
  await expect.poll(() => odds(page), { timeout: 15_000 }).toEqual(["|00⟩ 25%", "|01⟩ 25%", "|10⟩ 25%", "|11⟩ 25%"]);
  await expect(handsOn(page)).toContainText("Not entangled: each qubit has its own arrow.");
});

test("a circuit is built, stepped through, undone and cleared", async ({ page }) => {
  await playground(page);
  const says = handsOn(page).locator("[aria-live]");
  const step = (n: number) => handsOn(page).getByRole("button", { name: new RegExp(`^Go to after step ${n}:`) });
  await press(page, "Add H on q0");
  await press(page, "Add Z on q0");
  await press(page, "Add H on q0");
  await expect(says).toContainText("only |1⟩ is left", { timeout: 15_000 });
  await press(page, "Back one step");
  await expect(step(2)).toHaveAttribute("aria-current", "step");
  await press(page, "Back to the start");
  await press(page, "Forward one step");
  await expect(says).toContainText("superposition of 2", { timeout: 15_000 });
  // After stepping back, a new gate takes the place of the steps that came next.
  await press(page, "Add X on q0");
  await expect(step(2)).toHaveAccessibleName(/X on q0/);
  await expect(step(3)).toHaveCount(0);
  await press(page, "Undo");
  await expect(step(2)).toHaveCount(0);
  await press(page, "Clear");
  await expect(step(1)).toHaveCount(0);
  await expect.poll(() => odds(page)).toEqual(["|0⟩ 100%", "|1⟩ 0%"]);
});

for (const own of [true, false])
  test(`full screen opens and closes ${own ? "with the browser's own" : "where the browser has none"}, and keeps the circuit`, async ({ page }) => {
    if (!own) await page.addInitScript(() => Object.defineProperty(document, "fullscreenEnabled", { get: () => false }));
    await playground(page);
    await press(page, "Bell state");
    await press(page, "Full screen");
    await expect(handsOn(page)).toHaveAttribute("data-full", "true");
    const [box, view] = [(await handsOn(page).boundingBox())!, page.viewportSize()!];
    expect([box.x, box.y, box.width, box.height].map(Math.round)).toEqual([0, 0, view.width, view.height]);
    await press(page, "Exit full screen");
    await expect(handsOn(page)).not.toHaveAttribute("data-full", "true");
    if (!own) {
      await press(page, "Full screen");
      await page.keyboard.press("Escape");
      await expect(handsOn(page)).not.toHaveAttribute("data-full", "true");
    }
    await expect.poll(() => odds(page), { timeout: 15_000 }).toEqual(["|00⟩ 50%", "|01⟩ 0%", "|10⟩ 0%", "|11⟩ 50%"]);
  });
