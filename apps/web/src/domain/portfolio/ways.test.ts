import { describe, expect, it } from "vitest";
import { LEVEL, type SectionId } from "./portfolio";
import { waysFor, type Looking } from "./ways";

const page = (...sections: [SectionId, string[]][]) => ({ sections: sections.map(([id, titles]) => ({ id, title: id, audience: "public" as const, items: titles.map((title, i) => ({ key: `${id}${i}`, title })) })) });
const FULL = page(["skills", ["Python", "Data science"]], ["communities", ["Night photographers"]], ["interests", ["Travel"]]);
const as = (patch: Partial<Looking>): Looking => ({ level: LEVEL.public, signedIn: false, networkId: "abc", topics: ["data", "design"], ...patch });
const labels = (w: ReturnType<typeof waysFor>) => ({ hero: w.hero.map((x) => x.label), at: Object.keys(w.at), end: w.end.map((x) => x.label) });

describe("waysFor", () => {
  it("gives someone without an account a way to connect, look around and make their own", () => {
    expect(labels(waysFor(FULL, as({})))).toEqual({ hero: ["Connect on WonderWorks"], at: ["skills", "communities"], end: ["Create your own portfolio", "What is WonderWorks?"] });
  });
  it("asks a member who isn't on the network to join it", () => {
    expect(labels(waysFor(FULL, as({ signedIn: true }))).end).toEqual(["Join the network", "My own portfolio"]);
  });
  it("lets a network member connect", () => {
    expect(labels(waysFor(FULL, as({ level: LEVEL.network, signedIn: true })))).toEqual({ hero: ["Connect on WonderWorks"], at: ["skills", "communities"], end: ["My own portfolio"] });
  });
  it("lets a connection write to them, and only a connection", () => {
    const w = waysFor(FULL, as({ level: LEVEL.connection, signedIn: true, messages: "/app/network/messages/c1" }));
    expect(w.hero).toEqual([{ label: "Send a message", href: "/app/network/messages/c1" }, { label: "View network profile", href: "/app/network/abc" }]);
    expect(labels(waysFor(FULL, as({ level: LEVEL.network, signedIn: true, messages: "/app/network/messages/c1" }))).hero).toEqual(["Connect on WonderWorks"]);
  });
  it("leads nowhere to a person whose profile this viewer may not open", () => {
    for (const level of [LEVEL.public, LEVEL.network, LEVEL.connection]) expect(waysFor(FULL, as({ level, networkId: undefined, messages: "/m" })).hero).toEqual([]);
  });
  it("names a topic only when it has a course this viewer could open", () => {
    expect(waysFor(FULL, as({})).at.skills?.href).toBe("/app/skill-up?topic=data");
    expect(waysFor(FULL, as({ topics: ["design"] })).at.skills).toEqual({ label: "Browse Skill Up courses", href: "/app/skill-up" });
    expect(JSON.stringify(waysFor(FULL, as({ topics: [] })))).not.toContain("skill-up");
  });
  it("puts what has no section to sit under after the page", () => {
    expect(labels(waysFor(page(["about", []]), as({})))).toMatchObject({ at: [], end: ["Browse Skill Up courses", "Find communities", "Create your own portfolio", "What is WonderWorks?"] });
  });
  it("gives the owner only the way back to the editor", () => {
    expect(labels(waysFor(FULL, as({ level: LEVEL.self, signedIn: true })))).toEqual({ hero: ["Edit my portfolio"], at: [], end: [] });
  });
});
