import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("../push/subscriptions", () => ({ notifyTenant: vi.fn(async () => ({ sent: 0 })) }));
vi.mock("../notifications/deliver", () => ({ deliver: vi.fn(async () => ({ pushed: 0, emailed: false })) }));
const open = vi.hoisted(() => ({ slugs: ["quantum-computing-basics"] }));
vi.mock("../skillup/catalogue", () => ({ coursesListedFor: async () => open.slugs.map((slug) => ({ slug, modules: [{ title: "m", lessons: [{ id: "1.2" }] }] })) }));

import type { Session } from "../auth";
import { resetTablesForTests, table } from "../db/table";
import * as N from "./network";
import * as C from "./communities";
import { relatedTo } from "./related";
import { DEFAULT_TIERS } from "@/domain/network/network";

const person = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com` });
const asha = person("u-asha");
const kunal = person("u-kunal");
const join = async (s: Session, name: string) => (await N.saveMyProfile(s, { name, headline: "", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: true })).publicId;
const COURSE = "quantum-computing-basics";
const about = (page = `/s/skillup/${COURSE}`) => ({ page, title: "Quantum Computing Basics" });

beforeEach(() => {
  resetTablesForTests();
  open.slugs = [COURSE];
});

describe("communities beside Find and courses", () => {
  it("shows nothing to someone who left the network", async () => {
    await join(asha, "Asha Rao");
    await C.createCommunity(asha, { name: "Quantum learners" }, true);
    await N.leaveNetwork(kunal);
    expect(await relatedTo(kunal, { topics: ["quantum"] })).toEqual({ onNetwork: false, communities: [], discussions: [] });
  });

  it("finds public ones that fit, and the viewer's own private ones, never someone else's or one they're banned from", async () => {
    await join(asha, "Asha Rao");
    const kunalId = await join(kunal, "Kunal Chakraborty");
    const pub = await C.createCommunity(asha, { name: "Quantum learners" }, true);
    const priv = await C.createCommunity(asha, { name: "Quantum founders", visibility: "private" }, true);
    await C.createCommunity(asha, { name: "Pastry chefs" }, true);
    const seen = await relatedTo(kunal, { q: "quantum" });
    expect(seen.communities).toEqual([{ id: pub.id, name: "Quantum learners", members: 1, joined: false }]);
    expect(seen.postIn).toBeUndefined();
    expect(JSON.stringify(seen)).not.toContain("u-asha");
    expect((await relatedTo(asha, { q: "quantum" })).communities.map((c) => c.id).sort()).toEqual([pub.id, priv.id].sort());
    await C.joinCommunity(kunal, pub.id);
    expect((await relatedTo(kunal, { q: "quantum" })).postIn).toBe(pub.id);
    await C.actOnMember(asha, pub.id, kunalId, "ban");
    expect((await relatedTo(kunal, { q: "quantum" })).communities).toEqual([]);
  });

  it("offers one under the module being searched, after those on the words", async () => {
    await join(asha, "Asha Rao");
    const under = await C.createCommunity(asha, { name: "Bargain hunters", module: "marketplace" }, true);
    expect((await relatedTo(asha, { q: "sofa", module: "marketplace" })).communities.map((c) => c.id)).toEqual([under.id]);
    expect((await relatedTo(asha, { q: "sofa", module: "events" })).communities).toEqual([]);
    const sofas = await C.createCommunity(asha, { name: "Sofa makers" }, true);
    expect((await relatedTo(asha, { q: "sofa", module: "marketplace" })).communities.map((c) => c.id)).toEqual([sofas.id, under.id]);
  });

  it("lists the discussions about a course and its lessons, only those the viewer may read", async () => {
    await join(asha, "Asha Rao");
    await join(kunal, "Kunal Chakraborty");
    const pub = await C.createCommunity(asha, { name: "Friday club" }, true);
    const priv = await C.createCommunity(asha, { name: "Bank CISOs", visibility: "private" }, true);
    const a = await C.startDiscussion(asha, pub.id, { title: "Stuck on qubits", body: "", about: about() }, true);
    const b = await C.startDiscussion(asha, pub.id, { title: "Lesson 1.2", body: "", about: about(`/s/skillup/${COURSE}--1-2`) }, true);
    const c = await C.startDiscussion(asha, priv.id, { title: "In private", body: "", about: about() }, true);
    const d = await C.startDiscussion(asha, pub.id, { title: "Held one", body: "", about: about() }, true);
    await table<{ id: string; state: string }>("network_threads").update({ id: d.id }, { state: "held" });
    expect((await relatedTo(kunal, { course: COURSE })).discussions.map((x) => x.id).sort()).toEqual([a.id, b.id].sort());
    expect((await relatedTo(asha, { course: COURSE })).discussions.map((x) => x.id)).toContain(c.id);
    // A course closed to this person says nothing about itself.
    open.slugs = [];
    expect((await relatedTo(kunal, { course: COURSE })).discussions).toEqual([]);
  });

  it("leaves out discussions by someone blocked", async () => {
    const ashaId = await join(asha, "Asha Rao");
    await join(kunal, "Kunal Chakraborty");
    const pub = await C.createCommunity(asha, { name: "Friday club" }, true);
    await C.startDiscussion(asha, pub.id, { title: "Stuck on qubits", body: "", about: about() }, true);
    await N.blockMember(kunal, ashaId);
    expect((await relatedTo(kunal, { course: COURSE })).discussions).toEqual([]);
  });
});
