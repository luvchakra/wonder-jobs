import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/notifications/deliver", () => ({ deliver: vi.fn(async () => ({ pushed: 0, emailed: false })) }));

import type { Session } from "@/server/auth";
import { EMPTY_DNA } from "@/domain/career/types";
import { cleanAttached } from "@/domain/network/communities";
import { DEFAULT_TIERS } from "@/domain/network/network";
import { buildPortfolio, cleanDraft, defaultDraft, portfolioHash, type PortfolioDraft } from "@/domain/portfolio/portfolio";
import { coursesOpenToAll } from "@/server/skillup/catalogue";
import { lessonKey, lessonsOf } from "@/domain/skills/courses";
import { writeClientState } from "@/server/clientState";
import { resetTablesForTests } from "@/server/db/table";
import { __resetModerationCache, reportListing } from "@/server/moderation";
import { actOnConnection, blockMember, requestConnection, saveMyProfile } from "@/server/network/network";
import { publishPost } from "@/server/network/social";
import { listingPreview } from "@/server/network/preview";
import { addPicture, erasePortfolio, exportPortfolio, myPicture, myPortfolio, portfolioOf, portfoliosOf, portfolioPicture, PORTFOLIO, publishPortfolio, saveDraft, unpublishPortfolio, viewPortfolio } from "./portfolio";
import { previewAround } from "./around";

let n = 0;
let asha: Session, ravi: Session, meera: Session;
const who = (name: string): Session => ({ userId: `${name}-${n}`, tenantId: `${name}-${n}`, email: `${name}@example.com`, name });
const career = (s: Session, name: string) => writeClientState(s.tenantId, "wj.career", 1, { dna: { ...EMPTY_DNA, name, headline: "Engineer", skills: [{ name: "Go", level: 3 }], history: { contact: { phone: "999888777", email: s.email }, summary: "Builds things.", experience: [], education: [{ id: "d", institution: "IIT", provenance: "USER_PROVIDED" }], certifications: [], projects: [], publications: [], researchInterests: [] } }, courseLessonsWatched: [] } as never);
const net = (s: Session, name: string, findBy: "everyone" | "connections" = "everyone") => saveMyProfile(s, { name, headline: "", location: "", about: "", skills: [], experience: [], education: [], tiers: DEFAULT_TIERS, findBy, requestsFrom: "everyone", statuses: [], shareUpdates: false });
/** What the browser's preview would send: the page built from the same sources. */
async function previewOf(s: Session, patch: Partial<PortfolioDraft> = {}) {
  const mine = await myPortfolio(s);
  await saveDraft(s, { ...mine.draft, ...patch });
  const { draft, sources } = await myPortfolio(s);
  const d = cleanDraft(draft, defaultDraft(sources));
  return portfolioHash(buildPortfolio(d, sources), d);
}
const publish = async (s: Session, patch: Partial<PortfolioDraft> = {}) => publishPortfolio(s, await previewOf(s, patch), true);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from([0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46]), Buffer.from([0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9])]);

beforeEach(async () => {
  resetTablesForTests();
  __resetModerationCache();
  vi.stubEnv("SECRET_ENCRYPTION_KEY", "test-secret-key-for-portfolio-0123456789abcdef");
  n++;
  [asha, ravi, meera] = ["asha", "ravi", "meera"].map(who);
  await career(asha, "Asha Rao");
});

describe("publishing", () => {
  it("shows nobody anything before Publish, and nothing the owner hid after it", async () => {
    const hash = await previewOf(asha);
    expect(await viewPortfolio("asha-rao", null)).toEqual({ state: "none" });
    await publishPortfolio(asha, hash, true);
    const v = await viewPortfolio("asha-rao", null);
    expect(v).toMatchObject({ state: "open", level: 0, content: { name: "Asha Rao" } });
    expect(JSON.stringify(v)).not.toMatch(/999888777|asha@example|asha-\d/);
  });

  it("needs the owner's own press, on the page they previewed", async () => {
    const hash = await previewOf(asha);
    await expect(publishPortfolio(asha, hash)).rejects.toMatchObject({ status: 409 });
    await career(asha, "Asha R. Rao");
    await expect(publishPortfolio(asha, hash, true)).rejects.toThrow(/changed since this page/);
    expect((await viewPortfolio("asha-rao", null)).state).toBe("none");
  });

  it("Off in Automation keeps it unpublished", async () => {
    const { defaultPolicy, POLICY_VERSION } = await import("@/domain/automation/policy");
    await writeClientState(asha.tenantId, "wj.automation", POLICY_VERSION, { policy: { ...defaultPolicy(), "network.portfolio": "off" }, defaultLevel: "continuous" });
    await expect(publish(asha)).rejects.toMatchObject({ status: 403 });
  });

  it("a later change stays private until it is published too; unpublishing closes the link at once", async () => {
    await publish(asha);
    await previewOf(asha, { headline: "Secret plan" });
    expect(JSON.stringify(await viewPortfolio("asha-rao", null))).not.toContain("Secret plan");
    await unpublishPortfolio(asha);
    expect((await viewPortfolio("asha-rao", null)).state).toBe("none");
  });

  it("a draft saved before there was a name gets its address once there is one", async () => {
    await saveDraft(meera, (await myPortfolio(meera)).draft);
    expect((await myPortfolio(meera)).draft.slug).toBe("");
    await career(meera, "Meera Iyer");
    const { draft, sources } = await myPortfolio(meera);
    expect(draft.slug).toBe("meera-iyer");
    await publishPortfolio(meera, portfolioHash(buildPortfolio(draft, sources), draft), true);
    expect((await viewPortfolio("meera-iyer", null)).state).toBe("open");
  });

  it("one address belongs to one person", async () => {
    await publish(asha);
    await career(ravi, "Asha Rao");
    expect((await myPortfolio(ravi)).draft.slug).toBe("asha-rao-2");
    await expect(publish(ravi, { slug: "asha-rao" })).rejects.toThrow(/already has that address/);
    expect((await viewPortfolio("asha-rao", asha)).state).toBe("open");
  });
});

describe("who sees it", () => {
  it("opens each section, and the page, only to the people it is for", async () => {
    await net(asha, "Asha Rao");
    await net(ravi, "Ravi Shah");
    await publish(asha, { audience: { ...(await myPortfolio(asha)).draft.audience, education: "connections", skills: "network" } });
    const ids = async (v: Session | null) => {
      const p = await viewPortfolio("asha-rao", v);
      return p.state === "open" ? p.content.sections.map((s) => s.id) : p.state;
    };
    expect(await ids(null)).toEqual(["about"]);
    // Signed in but not on the network is no more than anyone.
    expect(await ids(meera)).toEqual(["about"]);
    expect(await ids(ravi)).toEqual(expect.arrayContaining(["about", "skills"]));
    expect(await ids(ravi)).not.toContain("education");
    const pub = (await viewPortfolio("asha-rao", ravi)) as { networkId?: string };
    const c = await requestConnection(ravi, pub.networkId!, {}, true);
    expect(await ids(ravi)).not.toContain("education");
    await actOnConnection(asha, c.connectionId!, "accept");
    expect(await ids(ravi)).toContain("education");
    // Their conversation is offered to the connection alone.
    expect(await viewPortfolio("asha-rao", ravi)).toHaveProperty("messages", `/app/network/messages/${c.connectionId}`);
    for (const v of [null, meera, asha]) expect(await viewPortfolio("asha-rao", v)).not.toHaveProperty("messages");
    // The owner's preview leads to the same network profile, and to none for strangers once they can't find it.
    expect((await previewAround(asha)).networkId).toEqual({ others: pub.networkId, connections: pub.networkId });
    await net(asha, "Asha Rao", "connections");
    expect((await previewAround(asha)).networkId).toEqual({ connections: pub.networkId });

    await publish(asha, { openTo: "connections" });
    expect(await viewPortfolio("asha-rao", null)).toEqual({ state: "closed", openTo: "connections" });
    expect(await ids(ravi)).toContain("about");
  });

  it("a block hides it, and Connect is offered only when the network profile can be opened", async () => {
    const id = (await net(asha, "Asha Rao")).publicId;
    await net(ravi, "Ravi Shah");
    await publish(asha);
    expect(await portfolioOf(ravi, id)).toBe("asha-rao");
    await blockMember(ravi, id);
    expect((await viewPortfolio("asha-rao", ravi)).state).toBe("none");
    expect(await portfolioOf(ravi, id)).toBeUndefined();
    await net(asha, "Asha Rao", "connections");
    expect(await viewPortfolio("asha-rao", null)).not.toHaveProperty("networkId");
  });

  it("a community's member list links only the pages this viewer may open", async () => {
    const id = (await net(asha, "Asha Rao")).publicId;
    const raviId = (await net(ravi, "Ravi Shah")).publicId;
    const seen = async (s: Session) => [...(await portfoliosOf(s, [id, raviId]))];
    // Nothing before it's published, and none for someone without one.
    expect(await seen(ravi)).toEqual([]);
    const { id: page } = await publish(asha, { openTo: "network" });
    expect(await seen(ravi)).toEqual([[id, "asha-rao"]]);
    // Signed in but not on the network is no more than anyone.
    expect(await seen(meera)).toEqual([]);
    // Connections only: closed until they are connected; its owner always has it.
    await publish(asha, { openTo: "connections" });
    expect(await seen(ravi)).toEqual([]);
    expect(await seen(asha)).toEqual([[id, "asha-rao"]]);
    const c = await requestConnection(ravi, id, {}, true);
    expect(await seen(ravi)).toEqual([]);
    await actOnConnection(asha, c.connectionId!, "accept");
    expect(await seen(ravi)).toEqual([[id, "asha-rao"]]);
    // Taken down, it's gone for everyone else.
    for (const r of ["r1", "r2", "r3"]) await reportListing(`${r}-${n}`, PORTFOLIO, page, "spam", "");
    expect(await seen(ravi)).toEqual([]);
    expect(await seen(asha)).toEqual([[id, "asha-rao"]]);
  });

  it("a block, in either direction, or unpublishing takes the link away", async () => {
    const id = (await net(asha, "Asha Rao")).publicId;
    const raviId = (await net(ravi, "Ravi Shah")).publicId;
    await publish(asha);
    await career(ravi, "Ravi Shah");
    await publish(ravi);
    expect([...(await portfoliosOf(ravi, [id]))]).toEqual([[id, "asha-rao"]]);
    await blockMember(ravi, id);
    expect((await portfoliosOf(ravi, [id])).size).toBe(0);
    expect((await portfoliosOf(asha, [raviId])).size).toBe(0);
    await net(meera, "Meera");
    expect((await portfoliosOf(meera, [id])).size).toBe(1);
    await unpublishPortfolio(asha);
    expect((await portfoliosOf(meera, [id])).size).toBe(0);
  });

  it("enough reports take it down for everyone but its owner", async () => {
    const { id } = await publish(asha);
    for (const r of ["r1", "r2", "r3"]) await reportListing(`${r}-${n}`, PORTFOLIO, id, "spam", "");
    expect((await viewPortfolio("asha-rao", null)).state).toBe("none");
    expect((await viewPortfolio("asha-rao", asha)).state).toBe("open");
    expect((await myPortfolio(asha)).status?.takenDown).toBe(true);
  });
});

describe("completed courses", () => {
  it("shows only courses watched to the end, and none for someone who hasn't started", async () => {
    expect((await myPortfolio(asha)).sources.items.courses).toEqual([]);
    const course = (await coursesOpenToAll())!.find((c) => lessonsOf(c).length > 1)!;
    const keys = lessonsOf(course).map((l) => lessonKey(course, l));
    const watch = (k: string[]) => writeClientState(asha.tenantId, "wj.career", 1, { dna: { ...EMPTY_DNA, name: "Asha Rao" }, courseLessonsWatched: k } as never);
    await watch(keys.slice(1));
    // One part way through is only suggested: off until the member turns it on, and not said to be finished.
    expect((await myPortfolio(asha)).sources.items.courses).toMatchObject([{ title: course.title, auto: false, sub: "Learning now on WonderWorks Skill Up" }]);
    await watch(keys);
    expect((await myPortfolio(asha)).sources.items.courses).toMatchObject([{ title: course.title, auto: true }]);
  });
});

describe("pictures", () => {
  it("open only through a page that shows them, to someone who sees that section", async () => {
    const { id } = await addPicture(asha, jpeg, "image/jpeg");
    const work = [{ id: "w1", title: "Poster", detail: "", url: "", image: id }];
    await expect(myPicture(ravi, id)).rejects.toMatchObject({ status: 404 });
    await publish(asha);
    await expect(portfolioPicture("asha-rao", id, null)).rejects.toMatchObject({ status: 404 });
    await publish(asha, { work });
    expect((await portfolioPicture("asha-rao", id, null)).mime).toBe("image/jpeg");
    await publish(asha, { audience: { ...(await myPortfolio(asha)).draft.audience, work: "network" } });
    await expect(portfolioPicture("asha-rao", id, null)).rejects.toMatchObject({ status: 404 });
  });
});

describe("in the feed, and the owner's data rights", () => {
  it("a post can carry a portfolio; its card shows only what anyone may see", async () => {
    await net(asha, "Asha Rao");
    await publish(asha);
    await expect(publishPost(asha, { text: "My page", audience: "connections", about: { page: "/p/asha-rao", title: "Asha Rao's portfolio" } }, true)).resolves.toHaveProperty("id");
    expect(await listingPreview("/p/asha-rao")).toMatchObject({ title: "Asha Rao", by: "Portfolio" });
    await publish(asha, { openTo: "network" });
    expect(await listingPreview("/p/asha-rao")).toBeNull();
  });

  it("a community discussion can carry one too, and nothing that only looks like one", () => {
    expect(cleanAttached({ page: "/p/asha-rao", title: "Asha Rao" })).toEqual({ page: "/p/asha-rao", title: "Asha Rao", module: "" });
    for (const page of ["/p/asha-rao/photo", "/p/A", "https://evil.com/p/asha-rao", "/p/../api"]) expect(cleanAttached({ page, title: "x" })).toBeNull();
  });

  it("exports and erases only the owner's", async () => {
    await addPicture(asha, jpeg, "image/jpeg");
    await publish(asha);
    await career(ravi, "Ravi Shah");
    await publish(ravi);
    expect(await exportPortfolio(asha.tenantId)).toMatchObject({ address: "/p/asha-rao", pictures: [{ type: "image/jpeg" }] });
    await erasePortfolio(asha.tenantId);
    expect((await viewPortfolio("asha-rao", null)).state).toBe("none");
    expect(await exportPortfolio(asha.tenantId)).toMatchObject({ address: null, pictures: [] });
    expect((await viewPortfolio("ravi-shah", null)).state).toBe("open");
  });
});
