import { expect, test } from "@playwright/test";
import { UI_PREVIEW_KEY } from "../src/domain/platform/ui";
import { openApp } from "./fixtures/sample";

/**
 * TOPROW-001 the top bar's icons on a phone are one set (owner, 2026-12-29: "Redesign the network icon so it doesn't look
 * odd in the row"): Network has its neighbours' colour, line and size. A picture of the row is kept with the report.
 */
for (const look of ["1", "2", "3"] as const) {
  test(`TOPROW-001 the network icon matches the icons beside it, look ${look}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [UI_PREVIEW_KEY, look]);
    await openApp(page, "/app/jobs");
    const top = page.locator("[data-top-bar]");
    const drawn = (name: string) =>
      top.getByRole("link", { name }).locator("svg").first().evaluate((el) => {
        const { stroke, strokeWidth, filter } = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return { stroke, strokeWidth, filter, width: box.width, height: box.height, middle: box.y + box.height / 2 };
      });
    await expect(top.getByRole("link", { name: "Open my network" })).toBeVisible();
    expect(await drawn("Open my network")).toEqual(await drawn("Messages"));
    await info.attach(`top row, look ${look}`, { body: await top.screenshot(), contentType: "image/png" });
  });
}

/**
 * TOPROW-002 in Network, the network icon's place holds a magnifying glass for jobs that opens Find (owner, 2026-12-29), in
 * its neighbours' colour, line and size.
 */
for (const look of ["1", "2", "3"] as const) {
  test(`TOPROW-002 in Network a magnifying glass leads back to Find, look ${look}`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [UI_PREVIEW_KEY, look]);
    await openApp(page, "/app/saved");
    const top = page.locator("[data-top-bar]");
    await top.getByRole("link", { name: "Open my network" }).click();
    const find = top.getByRole("link", { name: "Back to Find", exact: true });
    await expect(find).toBeVisible();
    const drawn = (name: string) =>
      top.getByRole("link", { name, exact: true }).locator("svg").first().evaluate((el) => {
        const { stroke, strokeWidth, filter } = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return { stroke, strokeWidth, filter, width: box.width, height: box.height, middle: box.y + box.height / 2 };
      });
    expect(await drawn("Back to Find")).toEqual(await drawn("Messages"));
    await info.attach(`Network's top row, look ${look}`, { body: await top.screenshot(), contentType: "image/png" });
    await find.click();
    await expect(page).toHaveURL(/\/app\/jobs$/);
  });
}
