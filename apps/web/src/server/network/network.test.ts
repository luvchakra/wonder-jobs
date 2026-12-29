import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("../push/subscriptions", () => ({ notifyTenant: vi.fn(async () => ({ sent: 0 })) }));

import type { Session } from "../auth";
import { resetTablesForTests } from "../db/table";
import { stateStore } from "../state";
import { PRIVACY_NOTICE_VERSION } from "@/content/privacy";
import { recordConsent, recordPrivacyRequest, resetPrivacyMemory } from "../privacy/records";
import * as N from "./network";
import { networkIdFor, networkIdsFor } from "./links";
import { DEFAULT_TIERS, cleanProfile, mayOpen, pairKey, shortName, type NetworkProfileInput } from "@/domain/network/network";

const person = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com` });
const asha = person("u-asha");
const kabir = person("u-kabir");
const rahul = person("u-rahul");
const vik = person("u-vik");

const base = (name: string, more: Partial<NetworkProfileInput> = {}): Partial<NetworkProfileInput> => ({ name, headline: "IAM lead", location: "Bengaluru", about: "About me", skills: ["SailPoint", "Okta"], experience: [{ title: "IAM Lead", org: "A bank", start: "2022", current: true }], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: true, ...more });
const join = async (s: Session, name: string, more: Partial<NetworkProfileInput> = {}) => (await N.saveMyProfile(s, base(name, more))).publicId;
const connect = async (a: Session, b: Session, bId: string) => {
  const v = await N.requestConnection(a, bId, { how: "Worked together", note: "Hi" }, true);
  await N.actOnConnection(b, v.connectionId!, "accept");
};

beforeEach(async () => {
  resetTablesForTests();
  resetPrivacyMemory();
  for (const s of [asha, kabir, rahul, vik]) for (const d of ["wj.network", "wj.career", "wj.avatar"] as const) await stateStore.remove(s.tenantId, d);
});

describe("the rules (domain/network)", () => {
  it("shows a short name when the full name isn't for the viewer, and keeps unknown choices at the defaults", () => {
    expect(shortName("Kabir Chatterjee")).toBe("Kabir C.");
    expect(shortName("Asha")).toBe("Asha");
    expect(pairKey("b", "a")).toBe(pairKey("a", "b"));
    const p = cleanProfile({ name: " Asha Rao ", tiers: { ...DEFAULT_TIERS, experience: "public" as never }, findBy: "all" as never, statuses: ["open_to_work", "nope" as never] });
    expect(p).toMatchObject({ name: "Asha Rao", findBy: "everyone", statuses: ["open_to_work"] });
    expect(p.tiers.experience).toBe("connections");
    expect(mayOpen("connections", "none")).toBe(false);
    expect(mayOpen("connections", "pending_in")).toBe(true);
  });
});

const told = (id: string, noticeVersion: string = PRIVACY_NOTICE_VERSION) => recordConsent(id, { purpose: "privacy_notice", noticeVersion, granted: true });

describe("network profiles", () => {
  it("someone who left can't browse, and leaving removes the profile", async () => {
    const ashaId = await join(asha, "Asha Rao");
    await N.leaveNetwork(kabir);
    await expect(N.people(kabir, "asha")).rejects.toThrow(/You left the network/);
    await expect(N.viewMember(kabir, ashaId)).rejects.toThrow(/You left the network/);
    await join(kabir, "Kabir Chatterjee");
    expect((await N.people(kabir, "asha")).people.map((p) => p.name)).toEqual(["Asha Rao"]);
    await N.leaveNetwork(asha);
    expect((await N.people(kabir, "asha")).people).toEqual([]);
    await expect(N.viewMember(kabir, ashaId)).rejects.toThrow(/isn't on the network/);
  });

  const career = (more: object = {}) => ({ state: { dna: { name: "Kabir Chatterjee", headline: "IAM lead", preferredLocations: ["Remote"], skills: [{ name: "Okta" }], history: { summary: "My story", contact: { location: "12 MG Road, Bengaluru, India", email: "k@example.com", phone: "99999" }, experience: [{ title: "IAM Lead", employer: "A bank", startDate: "2022", current: true }], education: [{ institution: "IIT" }] }, ...more } } });

  it("everyone is on it by default with their basics only, following the Career Profile until they save their own", async () => {
    await stateStore.put("u-kabir", "wj.career", career());
    await told("u-kabir");
    const ashaId = await join(asha, "Asha Rao");
    expect((await N.people(kabir, "asha")).people.map((p) => p.id)).toEqual([ashaId]);
    const mine = (await N.myProfile(kabir))!;
    expect(mine).toMatchObject({ auto: true, name: "Kabir Chatterjee", headline: "IAM lead", location: "Bengaluru, India", skills: ["Okta"], about: "", experience: [], education: [], findBy: "everyone" });
    expect(JSON.stringify(await N.profiles().one({ tenant_id: "u-kabir" }))).not.toMatch(/example\.com|99999|MG Road|My story|A bank/);
    await N.followCareer(kabir, career({ headline: "IAM director" }));
    expect(await N.myProfile(kabir)).toMatchObject({ publicId: mine.publicId, headline: "IAM director", auto: true });
    // Their own save adds the rest, isn't announced as a new role, and is never written over.
    await join(kabir, "Kabir Chatterjee");
    await N.followCareer(kabir, career({ headline: "Something else" }));
    expect(await N.myProfile(kabir)).toMatchObject({ publicId: mine.publicId, headline: "IAM lead", auto: false });
    expect(await N.updates().find({ tenant_id: "u-kabir" })).toEqual([]);
  });

  it("never shows the start of an email as a name: Member, until they add one", async () => {
    await stateStore.put("u-kabir", "wj.career", career({ name: "u-Kabir" }));
    await told("u-kabir");
    const id = (await N.myProfile(kabir))!.publicId;
    expect(await N.myProfile(kabir)).toMatchObject({ auto: true, name: "", headline: "IAM lead" });
    await join(asha, "Asha Rao");
    expect((await N.viewMember(asha, id)).name).toBe("Member");
    await N.followCareer(kabir, career());
    expect(await N.myProfile(kabir)).toMatchObject({ name: "Kabir Chatterjee" });
  });

  it("never adds back someone who left, until they join again", async () => {
    await N.myProfile(kabir);
    await N.leaveNetwork(kabir);
    await N.followCareer(kabir, career());
    expect(await N.myProfile(kabir)).toBeNull();
    expect(await N.profiles().one({ tenant_id: "u-kabir" })).toBeUndefined();
    await join(kabir, "Kabir Chatterjee");
    expect(await N.myProfile(kabir)).toMatchObject({ auto: false });
  });

  it("uses the account's name when there is no Career Profile, and shows nobody without a name", async () => {
    await join(asha, "Asha Rao");
    await told("u-rahul");
    await told("u-vik");
    await N.myProfile({ ...rahul, name: "Rahul Sen" });
    await N.myProfile(vik);
    expect((await N.people(asha, "")).people.map((p) => p.name)).toEqual(["Rahul Sen"]);
  });

  it("someone who agreed before this was the rule can use the network, but strangers find them only once told", async () => {
    await join(asha, "Asha Rao");
    await told("u-rahul", "2026-12-25");
    const me = { ...rahul, name: "Rahul Sen" };
    const mine = (await N.myProfile(me))!;
    expect(mine).toMatchObject({ auto: true, findBy: "connections" });
    expect((await N.people(asha, "rahul")).people).toEqual([]);
    await expect(N.viewMember(asha, mine.publicId)).rejects.toThrow(/isn't on the network/);
    await recordConsent("u-rahul", { purpose: "privacy_notice_seen", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
    await N.listMember(me);
    // The one-line card doesn't mention the Network, so closing it doesn't make them findable.
    expect((await N.people(asha, "rahul")).people).toEqual([]);
    // The cards before it did.
    await recordConsent("u-rahul", { purpose: "privacy_notice_seen", noticeVersion: "2026-12-29", granted: true });
    await N.listMember(me);
    expect((await N.people(asha, "rahul")).people.map((p) => p.id)).toEqual([mine.publicId]);
    // Someone who left, or set their own choice, isn't touched by being told.
    await join(rahul, "Rahul Sen", { findBy: "link" });
    await N.listMember(me);
    expect(await N.myProfile(rahul)).toMatchObject({ findBy: "link" });
    await N.leaveNetwork(rahul);
    await N.listMember(me);
    expect(await N.myProfile(rahul)).toBeNull();
  });

  it("someone under 18 isn't suggested, searchable or openable by strangers until they choose; a deleted account isn't added", async () => {
    await join(asha, "Asha Rao");
    await recordConsent("u-rahul", { purpose: "guardian_consent", noticeVersion: PRIVACY_NOTICE_VERSION, granted: true });
    await told("u-rahul");
    await N.listMember({ ...rahul, name: "Rahul Sen" });
    const young = (await N.myProfile({ ...rahul, name: "Rahul Sen" }))!;
    expect(young).toMatchObject({ findBy: "connections", requestsFrom: "second" });
    expect((await N.people(asha, "rahul")).people).toEqual([]);
    await expect(N.viewMember(asha, young.publicId)).rejects.toThrow(/isn't on the network/);
    await recordPrivacyRequest("u-vik", "erasure", "completed");
    expect(await N.myProfile(vik)).toBeNull();
  });

  it("shows each part only to the viewers its tier allows, and never an account id or email", async () => {
    const ashaId = await join(asha, "Asha Rao", { tiers: { ...DEFAULT_TIERS, name: "connections", about: "hidden" } });
    const kabirId = await join(kabir, "Kabir Chatterjee");
    const before = await N.viewMember(kabir, ashaId);
    expect(before).toMatchObject({ name: "Asha R.", relation: "none", headline: "IAM lead", sharedSkills: ["SailPoint", "Okta"] });
    expect(before.experience).toBeUndefined();
    expect(before.about).toBeUndefined();
    expect(before.connections).toBeUndefined();
    await connect(kabir, asha, ashaId);
    const after = await N.viewMember(kabir, ashaId);
    expect(after).toMatchObject({ name: "Asha Rao", relation: "connected" });
    expect(after.experience).toHaveLength(1);
    expect(after.about).toBeUndefined();
    const all = JSON.stringify([after, await N.myNetwork(kabir), await N.viewMember(asha, kabirId)]);
    expect(all).not.toContain("u-asha");
    expect(all).not.toContain("u-kabir");
    expect(all).not.toContain("@example.com");
  });

  it("respects who can find you: by link only isn't searchable, connections only can't be opened by strangers", async () => {
    const linkId = await join(asha, "Asha Rao", { findBy: "link" });
    const closedId = await join(rahul, "Rahul Sen", { findBy: "connections" });
    await join(kabir, "Kabir Chatterjee");
    expect((await N.people(kabir, "asha")).people).toEqual([]);
    expect((await N.people(kabir, "")).people).toEqual([]);
    expect((await N.viewMember(kabir, linkId)).name).toBe("Asha Rao");
    await expect(N.viewMember(kabir, closedId)).rejects.toThrow(/isn't on the network/);
    // Rahul asks Kabir: now Kabir may look at who is asking.
    const kabirId = (await N.myProfile(kabir))!.publicId;
    await N.requestConnection(rahul, kabirId, {}, true);
    expect(await N.viewMember(kabir, closedId)).toMatchObject({ relation: "pending_in" });
  });

  it("shows a photo only when there is one and its tier allows", async () => {
    await stateStore.put("u-asha", "wj.avatar", { data: Buffer.from("photo").toString("base64"), type: "image/png", updatedAt: "2026-11-20" });
    const ashaId = await join(asha, "Asha Rao", { tiers: { ...DEFAULT_TIERS, photo: "connections" } });
    await join(kabir, "Kabir Chatterjee");
    expect((await N.viewMember(kabir, ashaId)).photo).toBe(false);
    await expect(N.memberPhoto(kabir, ashaId)).rejects.toThrow(/No photo/);
    await connect(kabir, asha, ashaId);
    expect((await N.memberPhoto(kabir, ashaId)).bytes.toString()).toBe("photo");
  });
});

describe("requests and connections", () => {
  it("needs the other person's accept; ignoring is never revealed; only the two people can act", async () => {
    const ashaId = await join(asha, "Asha Rao");
    await join(kabir, "Kabir Chatterjee");
    await join(rahul, "Rahul Sen");
    await expect(N.requestConnection(kabir, ashaId, {})).rejects.toThrow(/Check what goes/);
    const sent = await N.requestConnection(kabir, ashaId, { how: "Met at an event", note: "Hello Asha" }, true);
    expect(sent.relation).toBe("pending_out");
    // Asked: she stays on his People tab as Requested, and he shows on hers as a request to answer.
    expect((await N.people(kabir, "")).people.filter((p) => p.name === "Asha Rao").map((p) => p.relation)).toEqual(["pending_out"]);
    expect((await N.people(asha, "")).people[0]).toMatchObject({ name: "Kabir Chatterjee", relation: "pending_in" });
    await expect(N.requestConnection(kabir, ashaId, {}, true)).rejects.toThrow(/already asked/);
    const [inv] = (await N.myNetwork(asha)).invitations;
    expect(inv).toMatchObject({ name: "Kabir Chatterjee", note: "Hello Asha", how: "Met at an event", relation: "pending_in" });
    await expect(N.actOnConnection(rahul, inv.connectionId!, "accept")).rejects.toThrow(/isn't yours/);
    await expect(N.actOnConnection(kabir, inv.connectionId!, "accept")).rejects.toThrow(/already changed/);
    await N.actOnConnection(asha, inv.connectionId!, "ignore");
    expect((await N.myNetwork(asha)).invitations).toEqual([]);
    // Kabir still sees "Requested", and can't ask again.
    expect((await N.myNetwork(kabir)).sent.map((p) => p.name)).toEqual(["Asha Rao"]);
    await expect(N.requestConnection(kabir, ashaId, {}, true)).rejects.toThrow(/already asked/);
    // Asha may change her mind and ask Kabir herself.
    const kabirId = (await N.myProfile(kabir))!.publicId;
    const back = await N.requestConnection(asha, kabirId, {}, true);
    await N.actOnConnection(kabir, back.connectionId!, "accept");
    expect((await N.myNetwork(kabir)).connections.map((p) => p.name)).toEqual(["Asha Rao"]);
    // Connected: still on the People tab, once, marked connected.
    expect((await N.people(kabir, "")).people.filter((p) => p.name === "Asha Rao").map((p) => p.relation)).toEqual(["connected"]);
    await N.actOnConnection(asha, back.connectionId!, "remove");
    expect((await N.people(kabir, "")).people.some((p) => p.name === "Asha Rao")).toBe(false);
    expect((await N.myNetwork(kabir)).connections).toEqual([]);
  });

  it("honours who may send requests, and counts mutual connections", async () => {
    const ashaId = await join(asha, "Asha Rao");
    const vikId = await join(vik, "Vikram Kumar", { requestsFrom: "second", skills: ["Zero Trust"] });
    const rahulId = await join(rahul, "Rahul Sen", { requestsFrom: "nobody" });
    await join(kabir, "Kabir Chatterjee");
    await expect(N.requestConnection(kabir, rahulId, {}, true)).rejects.toThrow(/aren't taking/);
    await expect(N.requestConnection(kabir, vikId, {}, true)).rejects.toThrow(/aren't taking/);
    await connect(kabir, asha, ashaId);
    await connect(vik, asha, ashaId);
    const v = await N.viewMember(kabir, vikId);
    expect(v).toMatchObject({ mutual: 1, mutualNames: ["Asha Rao"], canRequest: true });
    const suggested = (await N.people(kabir, "")).people;
    expect(suggested.find((p) => p.id === vikId)?.reason).toBe("1 mutual connection");
    expect(suggested.some((p) => p.id === rahulId)).toBe(false);
  });

  it("a block hides both people from each other and ends the connection, silently", async () => {
    const ashaId = await join(asha, "Asha Rao");
    const kabirId = await join(kabir, "Kabir Chatterjee");
    await connect(kabir, asha, ashaId);
    await N.blockMember(asha, kabirId);
    expect((await N.myNetwork(kabir)).connections).toEqual([]);
    expect((await N.people(kabir, "asha")).people).toEqual([]);
    await expect(N.viewMember(kabir, ashaId)).rejects.toThrow(/isn't on the network/);
    await expect(N.requestConnection(kabir, ashaId, {}, true)).rejects.toThrow(/isn't on the network/);
    await expect(N.viewMember(asha, kabirId)).rejects.toThrow(/isn't on the network/);
  });

  it("gives a module a person's network id only when the network itself would show them to this viewer", async () => {
    const ashaId = await join(asha, "Asha Rao");
    const rahulId = await join(rahul, "Rahul Sen", { findBy: "link" });
    await join(vik, "Vikram Kumar", { findBy: "connections" });
    // Not on the network yourself: no links at all.
    expect(await networkIdFor("u-kabir", "u-asha")).toBeNull();
    const kabirId = await join(kabir, "Kabir Chatterjee");
    expect(await networkIdFor("u-kabir", "u-asha")).toBe(ashaId);
    expect(await networkIdFor("u-kabir", "u-kabir")).toBeNull();
    expect(await networkIdFor("u-kabir", "u-nobody")).toBeNull();
    // By link only, or connections only: a module page is not their link.
    expect([...(await networkIdsFor("u-kabir", ["u-asha", "u-rahul", "u-vik"])).keys()]).toEqual(["u-asha"]);
    // Once connected, they show.
    await connect(kabir, rahul, rahulId);
    expect(await networkIdFor("u-kabir", "u-rahul")).toBe(rahulId);
    // A block hides both ways.
    await N.blockMember(asha, kabirId);
    expect(await networkIdFor("u-kabir", "u-asha")).toBeNull();
    expect(await networkIdFor("u-asha", "u-kabir")).toBeNull();
  });

  it("notes a status turned on and a new role as updates, only when the member shares updates", async () => {
    await join(asha, "Asha Rao");
    await N.saveMyProfile(asha, base("Asha Rao", { statuses: ["open_to_work"], experience: [{ title: "Head of Identity", org: "A bank", start: "2026", current: true }], tiers: { ...DEFAULT_TIERS, experience: "everyone" } }));
    expect((await N.updates().find({ tenant_id: "u-asha" })).map((u) => u.text).sort()).toEqual(["is open to work.", "started a new role: Head of Identity at A bank."]);
    await join(kabir, "Kabir Chatterjee", { shareUpdates: false });
    await N.saveMyProfile(kabir, base("Kabir Chatterjee", { shareUpdates: false, statuses: ["hiring"] }));
    expect(await N.updates().find({ tenant_id: "u-kabir" })).toEqual([]);
  });
});
