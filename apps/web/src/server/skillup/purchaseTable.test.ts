import { beforeEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ message: "" }));
const fails = async () => {
  throw new Error(db.message);
};
vi.mock("../db/table", () => ({ table: () => ({ find: fails, remove: fails }) }));
vi.mock("../billing/credentials", () => ({ loadBillingKeys: async () => undefined }));

import { erasePurchases, exportPurchases, reconcileCourseOrders } from "./purchaseStore";

describe("an account before the purchases table exists", () => {
  beforeEach(() => {
    db.message = "Could not read course purchases: Could not find the table 'wonderjobs.course_purchases' in the schema cache";
  });
  it("is still exported and deleted, and the daily check passes", async () => {
    expect(await exportPurchases("asha")).toEqual([]);
    await expect(erasePurchases("asha")).resolves.toBeUndefined();
    expect(await reconcileCourseOrders()).toEqual({ checked: 0, paid: 0, errors: 0 });
  });
  it("doesn't pass off any other failure as having no purchases", async () => {
    db.message = "Could not read course purchases: connection refused";
    await expect(exportPurchases("asha")).rejects.toThrow("refused");
    await expect(erasePurchases("asha")).rejects.toThrow("refused");
  });
});
