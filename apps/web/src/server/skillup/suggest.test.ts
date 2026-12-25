import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("../push/subscriptions", () => ({ notifyTenant: vi.fn(async () => ({ sent: 0 })) }));
vi.mock("../notifications/deliver", () => ({ deliver: vi.fn(async () => ({ pushed: 0, emailed: false })) }));
vi.mock("./catalogue", () => ({
  coursesListedFor: async () => [
    { slug: "ai-for-finance", title: "AI for Finance", level: "beginner", skills: ["AI in Finance"], modules: [] },
    { slug: "hidden-one", title: "Hidden", level: "beginner", skills: [], modules: [], note: "Hidden, only admins see this" },
  ],
}));
const m = vi.hoisted(() => ({ gate: "ask" as string }));
vi.mock("@/server/auth", () => ({ requireSession: async () => ({ userId: "u-asha", tenantId: "u-asha", email: "asha@example.com" }) }));
vi.mock("@/server/modules/responses", () => ({ capabilityDecision: async () => m.gate }));

import { DEFAULT_TIERS } from "@/domain/network/network";
import { POST } from "@/app/api/skill-up/suggest/route";
import { setAssistModelForTests } from "../ai/assist";
import type { Session } from "../auth";
import { resetTablesForTests } from "../db/table";
import * as C from "../network/communities";
import * as N from "../network/network";
import { suggestFor } from "./suggest";

const person = (id: string): Session => ({ userId: id, tenantId: id, email: `${id}@example.com` });
const asha = person("u-asha");
const kunal = person("u-kunal");
const join = async (s: Session, name: string) => (await N.saveMyProfile(s, { name, headline: "", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: true })).publicId;
const search = { query: "reinsurance", module: "jobs", listings: [{ title: "Treaty underwriter", skills: ["Accounting"] }] };
const good = (id: string) => ({ id, use: "Underwriting", fit: "direct" });
let prompts: string[] = [];
const answer = (reply: unknown) =>
  setAssistModelForTests(async (_system, prompt) => {
    prompts.push(prompt);
    return typeof reply === "string" ? reply : JSON.stringify(reply);
  });

beforeEach(() => {
  resetTablesForTests();
  prompts = [];
  m.gate = "ask";
});

describe("courses and a community picked by a model", () => {
  it("keeps only ids it was given, and gives the community as the network shows it", async () => {
    await join(asha, "Asha Rao");
    const pub = await C.createCommunity(asha, { name: "Insurance people" }, true);
    answer({ field: "Insurance", courses: ["ai-for-finance", "hidden-one", "made-up", "ai-for-finance"].map(good), community: good(pub.id) });
    expect(await suggestFor(asha, search)).toEqual({ courses: ["ai-for-finance"], community: { id: pub.id, name: "Insurance people", members: 1, joined: true } });
    answer({ courses: [], community: good("cm_madeup") });
    expect(await suggestFor(asha, search)).toEqual({ courses: [] });
  });

  it("shows only what the model calls direct: a general skill or a loose link is not enough", async () => {
    await join(asha, "Asha Rao");
    const pub = await C.createCommunity(asha, { name: "Insurance people" }, true);
    answer({ field: "Psychology", courses: [{ id: "ai-for-finance", use: "Budgets", fit: "useful" }, { id: "ai-for-finance", fit: "loose" }], community: { id: pub.id, fit: "useful" } });
    expect(await suggestFor(asha, { ...search, query: "psychology" })).toEqual({ courses: [] });
  });

  it("sends the search and the listings, never the member, a private community, an admin's course or one they're banned from", async () => {
    await join(asha, "Asha Rao");
    const kunalId = await join(kunal, "Kunal Chakraborty");
    await C.createCommunity(kunal, { name: "Private circle", visibility: "private" }, true);
    const pub = await C.createCommunity(asha, { name: "Insurance people" }, true);
    answer({ courses: [] });
    await suggestFor(kunal, search);
    expect(prompts[0]).toContain("Treaty underwriter");
    expect(prompts[0]).toContain("Insurance people");
    for (const no of ["Private circle", "Kunal", "u-kunal", "hidden-one"]) expect(prompts[0]).not.toContain(no);
    await C.joinCommunity(kunal, pub.id);
    await C.actOnMember(asha, pub.id, kunalId, "ban");
    await suggestFor(kunal, { ...search, query: "claims" });
    expect(prompts[1]).not.toContain("Insurance people");
  });

  it("is null when the model can't be read, so Find keeps its own", async () => {
    answer("Sure! Here are some courses.");
    expect(await suggestFor(asha, search)).toBeNull();
  });

  it("isn't asked when the member turned it Off, for a therapist search, or for nothing", async () => {
    answer({ courses: [good("ai-for-finance")] });
    const ask = async (body: unknown) => ((await (await POST(new Request("http://x/api/skill-up/suggest", { method: "POST", body: JSON.stringify(body) }))).json()) as { picks: unknown }).picks;
    expect(await ask({ ...search, module: "therapists" })).toBeNull();
    expect(await ask({ ...search, query: "", listings: [] })).toBeNull();
    m.gate = "skip";
    expect(await ask(search)).toBeNull();
    expect(prompts).toEqual([]);
    m.gate = "run";
    expect(await ask(search)).toEqual({ courses: ["ai-for-finance"] });
  });
});
