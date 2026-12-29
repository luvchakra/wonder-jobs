import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { VISITOR_LIVE_PER_DAY, VISITOR_TOTAL_PER_DAY, indiaDay } from "@/domain/growth/visitorFind";
import { table } from "./db/table";
import { hiringRoute } from "./hiringRoute";
import { countVisitorSearch, resetVisitorFind, visitorReport } from "./visitorFind";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("./auth", () => ({ requireSession: getSession }));

const Body = z.object({ query: z.string(), places: z.array(z.string()), refresh: z.boolean().optional() });
type B = z.infer<typeof Body>;
const run = vi.fn(async (b: B & { visitor: string }) => ({ results: b.query === "nothing" ? [] : [{ id: "a", reach: b.visitor }] }));
const member = vi.fn(async () => ({ results: ["member"] }));
let n = 0;
const ask = (body: unknown, headers: Record<string, string> = { "x-wj-visitor": "1" }) =>
  hiringRoute<B>(new Request("https://x.test/api/m/events/search", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": `10.0.0.${n}`, ...headers } }), member, { schema: Body, visitor: { module: "events", run } });
const rows = () => table<{ day: string; module: string; words: string; places: string; searches: number; found_nothing: number }>("visitor_searches");
const kept = () => rows().find({ module: "events" });
const settled = () => new Promise((r) => setTimeout(r, 5));

beforeEach(async () => {
  vi.useRealTimers();
  n++;
  resetVisitorFind();
  run.mockClear();
  member.mockClear();
  getSession.mockReset().mockResolvedValue(new Response(null, { status: 401 }));
  for (const r of await rows().find({ module: "events" })) await rows().remove({ day: r.day });
});
afterEach(() => vi.useRealTimers());

describe("a module's search without an account", () => {
  it("answers as a visitor, never as the member who may be signed in", async () => {
    const res = await ask({ query: "yoga", places: ["Pune"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ results: [{ id: "a", reach: "live" }] });
    expect(member).not.toHaveBeenCalled();
    expect(getSession).not.toHaveBeenCalled();
  });
  it("is refused after 31 March 2027", async () => {
    vi.useFakeTimers({ now: new Date("2027-04-01T00:00:00+05:30"), toFake: ["Date"] });
    expect((await ask({ query: "yoga", places: [] })).status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
  it("can't choose its own reach or force a fresh fetch, and a repeat is answered from memory", async () => {
    await ask({ query: "chess", places: [], refresh: true, visitor: "member" });
    expect(run).toHaveBeenCalledWith({ query: "chess", places: [], refresh: undefined, visitor: "live" });
    await ask({ query: "chess", places: [] });
    expect(run).toHaveBeenCalledTimes(1);
  });
  it("only reads what is stored past the day's live limit, and stops past the day's total", async () => {
    const day = indiaDay();
    await rows().insert({ day, module: "events", words: "x", places: "", searches: VISITOR_LIVE_PER_DAY, found_nothing: 0 });
    expect(await (await ask({ query: "stored", places: [] })).json()).toEqual({ results: [{ id: "a", reach: "stored" }] });
    resetVisitorFind();
    await rows().update({ day, words: "x" }, { searches: VISITOR_TOTAL_PER_DAY });
    expect((await ask({ query: "too many", places: [] })).status).toBe(429);
  });
  it("limits one address", async () => {
    const all = [];
    for (let i = 0; i < 14; i++) all.push((await ask({ query: "same", places: [] })).status);
    expect(all.at(0)).toBe(200);
    expect(all.at(-1)).toBe(429);
  });
  it("counts words, day and result, and nothing about who asked", async () => {
    await ask({ query: "Yoga", places: ["Pune"] });
    await ask({ query: "yoga ", places: ["Pune"] });
    await ask({ query: "nothing", places: [] });
    await settled();
    expect((await kept()).sort((a, b) => b.searches - a.searches)).toEqual([
      { day: indiaDay(), module: "events", words: "yoga", places: "pune", searches: 2, found_nothing: 0 },
      { day: indiaDay(), module: "events", words: "nothing", places: "", searches: 1, found_nothing: 1 },
    ]);
  });
});

it("leaves our own searches out of every number, keeps nothing of them but a total, and still holds the day's limit", async () => {
  const all = () => rows().find({ module: "ours" });
  for (const r of await all()) await rows().remove({ day: r.day, module: "ours" });
  const res = await ask({ query: "nothing", places: ["Pune"] }, { "x-wj-visitor": "ours" });
  expect(res.status).toBe(200);
  await settled();
  expect(await kept()).toEqual([]);
  expect(await all()).toEqual([{ day: indiaDay(), module: "ours", words: "", places: "", searches: 1, found_nothing: 0 }]);
  const r = await visitorReport();
  expect(r.modules.some((m) => m.key === "ours")).toBe(false);
  expect(r.words.some((w) => w.module === "ours")).toBe(false);
  resetVisitorFind();
  await rows().update({ day: indiaDay(), module: "ours" }, { searches: VISITOR_TOTAL_PER_DAY });
  expect((await ask({ query: "one more", places: [] })).status).toBe(429);
  await rows().remove({ day: indiaDay(), module: "ours" });
});

it("reports totals by module and the words searched most", async () => {
  await countVisitorSearch("events", "chess", [], true);
  await countVisitorSearch("events", "chess", [], false);
  const r = await visitorReport();
  expect(r.modules.find((m) => m.key === "events")).toEqual({ key: "events", searches: 2, nothing: 1 });
  expect(r.words[0]).toEqual({ module: "events", words: "chess", places: "", searches: 2, nothing: 1 });
});
