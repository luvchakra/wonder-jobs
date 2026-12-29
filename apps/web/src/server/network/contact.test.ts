import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("../push/subscriptions", () => ({ notifyTenant: vi.fn(async () => ({ sent: 0 })) }));

import type { Session } from "../auth";
import { resetTablesForTests } from "../db/table";
import * as N from "./network";
import { shareThreadContact, stopThreadContact, threadContact } from "./contact";
import { DEFAULT_TIERS, type NetworkProfileInput } from "@/domain/network/network";

const person = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com` });
const asha = person("u-asha");
const kabir = person("u-kabir");
const rahul = person("u-rahul");
const join = async (s: Session, name: string, more: Partial<NetworkProfileInput> = {}) =>
  (await N.saveMyProfile(s, { name, headline: "IAM lead", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: true, ...more })).publicId;

beforeEach(() => resetTablesForTests());

describe("contact details between connections", () => {
  it("only the two connected people, only on their own press, masked until both share", async () => {
    const ashaId = await join(asha, "Asha Rao");
    const kabirId = await join(kabir, "Kabir Chatterjee");
    await join(rahul, "Rahul Sen");
    const pending = await N.requestConnection(kabir, ashaId, {}, true);
    const id = pending.connectionId!;
    // Not yet connected: no exchange.
    await expect(shareThreadContact(kabir, id, { email: "kabir@example.com" }, true)).rejects.toThrow(/isn't available/);
    await N.actOnConnection(asha, id, "accept");
    // The default for sharing contact details is Ask: without the confirmation it doesn't go.
    await expect(shareThreadContact(kabir, id, { email: "kabir@example.com" })).rejects.toThrow(/Check what goes/);
    await shareThreadContact(kabir, id, { email: "kabir@example.com", phone: "+91 98765 43210" }, true);
    expect((await threadContact(asha, id)).theirs).toEqual({ email: "ka•••@example.com", phone: "+9198•••••210", masked: true });
    await expect(threadContact(rahul, id)).rejects.toThrow(/isn't available/);
    const both = await shareThreadContact(asha, id, { email: "asha@example.com" }, true);
    expect(both.theirs).toMatchObject({ email: "kabir@example.com", masked: false });
    // A block ends it: neither can read the exchange.
    await N.blockMember(asha, kabirId);
    await expect(threadContact(kabir, id)).rejects.toThrow(/isn't available/);
    await expect(stopThreadContact(kabir, id)).rejects.toThrow(/isn't available/);
  });
});
