import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));

import type { Session } from "@/server/auth";
import { writeClientState } from "@/server/clientState";
import { resetTablesForTests } from "@/server/db/table";
import { __MemoryStore, __setJobsLakeStore } from "@/server/jobslake/store";
import { POLICY_VERSION, defaultPolicy } from "@/domain/automation/policy";
import { addPhoto } from "./photos";
import { publish, saveListing } from "./listings";
import { searchMarketplace } from "./search";

const seller: Session = { userId: "u-s", tenantId: "u-s", email: "seller@example.com", name: "Sana Rao" };
const buyer: Session = { userId: "u-b", tenantId: "u-b", email: "buyer@example.com", name: "Bo Lee" };
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46]), Buffer.from([0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9])]);

beforeEach(() => {
  resetTablesForTests();
  __setJobsLakeStore(new __MemoryStore());
});
afterEach(() => __setJobsLakeStore(undefined));

it("shows someone without an account a member's listing, never the seller's name or the photos they uploaded", async () => {
  await writeClientState(seller.tenantId, "wj.automation", POLICY_VERSION, { policy: { ...defaultPolicy(), "marketplace.publish": "automatic" }, defaultLevel: "guided" } as never);
  const l = await saveListing(seller, { title: "Study table", description: "Solid wood study table, two drawers.", category: "Furniture", price: 3500, condition: "Used", area: "Indiranagar" });
  await addPhoto(seller, l.listingId, jpeg);
  await publish(seller, l.listingId);
  const q = { query: "study table", places: [] };
  const own = (r: Awaited<ReturnType<typeof searchMarketplace>>) => r.results.find((x) => x.listingId === l.listingId);
  expect(own(await searchMarketplace(buyer, q))!.terms.photos).toHaveLength(1);
  const seen = own(await searchMarketplace(null, { ...q, visitor: "live" }))!;
  expect(seen).toMatchObject({ title: "Study table", seller: "", terms: { price: 3500, photos: [] } });
  expect(JSON.stringify(seen)).not.toMatch(/Sana|u-s|seller@/);
});
