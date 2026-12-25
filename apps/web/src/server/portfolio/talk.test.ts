import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/notifications/deliver", () => ({ deliver: vi.fn(async () => ({ pushed: 0, emailed: false })) }));
const { gone } = vi.hoisted(() => ({ gone: new Set<string>() }));
vi.mock("@/server/suspensions", async (real) => ({ ...(await real<object>()), suspendedIds: async () => gone }));

import type { Session } from "@/server/auth";
import { EMPTY_DNA } from "@/domain/career/types";
import { DEFAULT_TIERS } from "@/domain/network/network";
import { buildPortfolio, cleanDraft, defaultDraft, portfolioHash, type PortfolioDraft } from "@/domain/portfolio/portfolio";
import { setAssistModelForTests } from "@/server/ai/assist";
import { writeClientState } from "@/server/clientState";
import { resetTablesForTests } from "@/server/db/table";
import { __resetModerationCache } from "@/server/moderation";
import { blockMember, saveMyProfile } from "@/server/network/network";
import { erasePortfolio, exportPortfolio, myPortfolio, publishPortfolio, saveDraft, unpublishPortfolio } from "./portfolio";
import { writePortfolio, WRITES_A_DAY } from "./story";
import { comment, like, removeComment, reportRemark, talkFor } from "./talk";

let n = 0;
let asha: Session, ravi: Session, meera: Session;
const who = (name: string): Session => ({ userId: `t-${name}-${n}`, tenantId: `t-${name}-${n}`, email: `${name}@example.com`, name });
const career = (s: Session, name: string) => writeClientState(s.tenantId, "wj.career", 1, { dna: { ...EMPTY_DNA, name, headline: "Engineer", skills: [{ name: "Go", level: 3 }], history: { contact: { phone: "999888777", email: s.email }, summary: "Builds payment tools in Go for small shops.", experience: [], education: [], certifications: [], projects: [], publications: [], researchInterests: [] } }, courseLessonsWatched: [] } as never);
const net = (s: Session, name: string) => saveMyProfile(s, { name, headline: "", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy: "everyone", requestsFrom: "everyone", statuses: [], shareUpdates: false });
async function publish(s: Session, patch: Partial<PortfolioDraft> = {}) {
  await saveDraft(s, { ...(await myPortfolio(s)).draft, ...patch });
  const { draft, sources } = await myPortfolio(s);
  const d = cleanDraft(draft, defaultDraft(sources));
  return publishPortfolio(s, portfolioHash(buildPortfolio(d, sources), d), true);
}
const PAGE = "asha-rao";
const say = (s: Session, text: string, as: string) => comment(s, PAGE, text, as, true);

beforeEach(async () => {
  resetTablesForTests();
  __resetModerationCache();
  gone.clear();
  n++;
  [asha, ravi, meera] = ["asha", "ravi", "meera"].map(who);
  await Promise.all([career(asha, "Asha Rao"), career(ravi, "Ravi Iyer"), career(meera, "Meera Sen")]);
});

describe("likes and comments on a portfolio", () => {
  it("one like a member, taken back by the same member", async () => {
    await publish(asha);
    await like(ravi, PAGE, true, true);
    expect(await like(ravi, PAGE, true, true)).toMatchObject({ likes: 1, liked: true });
    expect(await talkFor(PAGE, null)).toMatchObject({ likes: 1, liked: false });
    expect((await like(ravi, PAGE, false, true)).likes).toBe(0);
  });

  it("goes out under the name on screen, and never shows who wrote it by account", async () => {
    await publish(asha);
    await expect(say(ravi, "Lovely", "Someone Else")).rejects.toMatchObject({ status: 409 });
    await expect(comment(ravi, PAGE, "Lovely", "Ravi Iyer", false)).rejects.toMatchObject({ status: 409 });
    await say(ravi, "Lovely", "Ravi Iyer");
    const seen = await talkFor(PAGE, null);
    expect(seen.comments).toMatchObject([{ name: "Ravi Iyer", body: "Lovely", mine: false, canDelete: false }]);
    expect(JSON.stringify(seen)).not.toMatch(/t-ravi|@example/);
  });

  it("is there only for people who may open the page, while it is live and the owner allows it", async () => {
    await expect(like(ravi, PAGE, true, true)).rejects.toMatchObject({ status: 404 });
    await publish(asha, { openTo: "connections" });
    await expect(say(ravi, "Hi", "Ravi Iyer")).rejects.toMatchObject({ status: 404 });
    await publish(asha, { openTo: "public" });
    await say(ravi, "Hi", "Ravi Iyer");
    await publish(asha, { talk: false });
    await expect(like(ravi, PAGE, true, true)).rejects.toMatchObject({ status: 409 });
    expect((await talkFor(PAGE, null)).comments).toEqual([]);
    await unpublishPortfolio(asha);
    expect((await talkFor(PAGE, null)).comments).toEqual([]);
  });

  it("the writer and the page's owner can remove a comment, nobody else", async () => {
    await publish(asha);
    const [c] = (await say(ravi, "One", "Ravi Iyer")).comments;
    await expect(removeComment(meera, PAGE, c.id)).rejects.toMatchObject({ status: 404 });
    expect((await removeComment(asha, PAGE, c.id)).comments).toEqual([]);
    const [d] = (await say(ravi, "Two", "Ravi Iyer")).comments;
    expect((await removeComment(ravi, PAGE, d.id)).comments).toEqual([]);
  });

  it("a reported comment goes for its reporter at once, and for everyone at three", async () => {
    await publish(asha);
    const [c] = (await say(ravi, "Rude", "Ravi Iyer")).comments;
    expect((await reportRemark(meera, PAGE, c.id, "")).comments).toEqual([]);
    expect((await talkFor(PAGE, null)).comments).toHaveLength(1);
    await reportRemark(who("x"), PAGE, c.id, "");
    await reportRemark(who("y"), PAGE, c.id, "");
    expect((await talkFor(PAGE, null)).comments).toEqual([]);
  });

  it("leaves out blocked and suspended people", async () => {
    await Promise.all([net(asha, "Asha Rao"), net(ravi, "Ravi Iyer"), net(meera, "Meera Sen")]);
    await publish(asha);
    await say(ravi, "Hello", "Ravi Iyer");
    await like(ravi, PAGE, true, true);
    const { profile } = await import("@/server/network/network").then((m) => m.profiles().one({ tenant_id: ravi.tenantId })).then((p) => ({ profile: p! }));
    await blockMember(meera, profile.public_id);
    expect((await talkFor(PAGE, meera)).comments).toEqual([]);
    gone.add(ravi.tenantId);
    expect(await talkFor(PAGE, null)).toMatchObject({ likes: 0, comments: [] });
  });

  it("deleting an account takes its comments and likes, and what others said on its page; the download has them", async () => {
    await publish(asha);
    await say(ravi, "Keep me", "Ravi Iyer");
    await like(ravi, PAGE, true, true);
    expect(JSON.stringify(await exportPortfolio(ravi.tenantId))).toContain("Keep me");
    await erasePortfolio(ravi.tenantId);
    expect(await talkFor(PAGE, null)).toMatchObject({ likes: 0, comments: [] });
    await say(meera, "On her page", "Meera Sen");
    await erasePortfolio(asha.tenantId);
    expect(JSON.stringify(await exportPortfolio(meera.tenantId))).not.toContain("On her page");
  });
});

describe("writing the first version", () => {
  const reply = (r: object) => JSON.stringify({ tagline: "I build payment tools for small shops.", about: "I build payment tools in Go.", offers: [], notes: [], closing: "Let's talk.", template: "console", ...r });

  it("hands back a draft and publishes nothing; the model never sees a name, email or phone", async () => {
    let asked = "";
    setAssistModelForTests(async (system, prompt) => ((asked = system + prompt), reply({})));
    await saveDraft(asha, (await myPortfolio(asha)).draft);
    const { patch, without } = await writePortfolio(asha);
    expect(without).toBeUndefined();
    expect(patch).toMatchObject({ tagline: "I build payment tools for small shops.", template: "console", story: { by: "ai" } });
    expect(asked).toContain("payment tools in Go");
    expect(asked).not.toMatch(/Asha|999888777|@example\.com/);
    expect((await myPortfolio(asha)).status?.slug ?? null).toBeNull();
  });

  it("uses the member's own sentences when AI is off, fails, or has written enough today", async () => {
    const model = vi.fn(async () => "not json");
    setAssistModelForTests(model);
    await saveDraft(asha, (await myPortfolio(asha)).draft);
    expect(await writePortfolio(asha)).toMatchObject({ without: "unavailable", patch: { story: { by: "rules" }, tagline: "Builds payment tools in Go for small shops." } });
    for (let i = 1; i < WRITES_A_DAY; i++) await writePortfolio(asha);
    model.mockClear();
    expect((await writePortfolio(asha)).without).toBe("today");
    const { defaultPolicy, POLICY_VERSION } = await import("@/domain/automation/policy");
    await writeClientState(asha.tenantId, "wj.automation", POLICY_VERSION, { policy: { ...defaultPolicy(), "network.portfolio_draft": "off" }, defaultLevel: "continuous" });
    expect((await writePortfolio(asha)).without).toBe("off");
    expect(model).not.toHaveBeenCalled();
  });
});
