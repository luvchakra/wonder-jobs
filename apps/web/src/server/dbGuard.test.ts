import { describe, expect, it, vi } from "vitest";
import { createDbGuard, storableJson } from "./dbGuard";

const ok = () => new Response("[]", { status: 200 });
const deferred = () => {
  let resolve!: (r: Response) => void;
  const p = new Promise<Response>((r) => (resolve = r));
  return { p, resolve };
};

describe("database guard", () => {
  it("never has more than the cap in flight; the rest wait their turn", async () => {
    let inFlight = 0;
    let peak = 0;
    const base = vi.fn(async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return ok();
    });
    const g = createDbGuard({ maxConcurrent: 3 }, base as unknown as typeof fetch);
    const all = await Promise.all(Array.from({ length: 30 }, () => g.fetch("https://db.example/rest")));
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(base).toHaveBeenCalledTimes(30);
    expect(peak).toBe(3);
  });

  it("refuses at once when the waiting line is full, instead of queueing without limit", async () => {
    const d = deferred();
    const g = createDbGuard({ maxConcurrent: 1, maxQueue: 2 }, (() => d.p) as unknown as typeof fetch);
    const first = g.fetch("u");
    const queued = [g.fetch("u"), g.fetch("u")];
    const refused = await g.fetch("u");
    expect(refused.status).toBe(503);
    expect(await refused.json()).toMatchObject({ code: "DB_BUSY" });
    d.resolve(ok());
    await Promise.all([first, ...queued]);
  });

  it("gives a hung request a deadline and answers busy", async () => {
    const base = ((_: unknown, init?: RequestInit) => new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))))) as unknown as typeof fetch;
    const g = createDbGuard({ timeoutMs: 20 }, base);
    const r = await g.fetch("u");
    expect(r.status).toBe(503);
    expect(g.state()).toMatchObject({ timedOut: 1, active: 0 });
  });

  it("stops calling a failing database for a cool-down, then lets one test request through", async () => {
    let now = 1_000;
    let status = 522;
    const base = vi.fn(async () => new Response("", { status }));
    const g = createDbGuard({ failuresToOpen: 3, coolDownMs: 10_000 }, base as unknown as typeof fetch, () => now);
    for (let i = 0; i < 3; i++) await g.fetch("u");
    expect(g.state().open).toBe(true);
    const fast = await g.fetch("u");
    expect(fast.status).toBe(503);
    expect(base).toHaveBeenCalledTimes(3); // refused without reaching the database
    now += 10_001;
    status = 200;
    expect((await g.fetch("u")).status).toBe(200); // the test request
    expect(g.state()).toMatchObject({ open: false, failures: 0 });
  });

  it("a caller's own cancel doesn't count against the database", async () => {
    const base = ((_: unknown, init?: RequestInit) =>
      new Promise((_r, reject) => (init?.signal?.aborted ? reject(new Error("aborted")) : init?.signal?.addEventListener("abort", () => reject(new Error("aborted")))))) as unknown as typeof fetch;
    const g = createDbGuard({ failuresToOpen: 1 }, base);
    const ac = new AbortController();
    const p = g.fetch("u", { signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toThrow();
    expect(g.state()).toMatchObject({ failures: 0, open: false });
  });

  it("says in the server log when it holds requests back: counts only, at most once every 10 seconds (WJ-874)", async () => {
    let now = 1_000;
    const lines: string[] = [];
    const base = vi.fn(async () => new Response("", { status: 522 }));
    const g = createDbGuard({ failuresToOpen: 2, coolDownMs: 60_000 }, base as unknown as typeof fetch, () => now, (l) => lines.push(l));
    await g.fetch("https://db.example.test/rest/v1/hiring_messages?tenant_id=eq.u-secret");
    expect(lines).toEqual([]); // one failure is not a stall
    await g.fetch("https://db.example.test/rest/v1/hiring_messages?tenant_id=eq.u-secret");
    expect(lines).toEqual(["[dbGuard] breaker opened after 2 failures: active=1 waiting=0 open=true failures=2 timedOut=0 refusedBusy=0 refusedBreaker=0"]);
    await g.fetch("u"); // refused while open, within 10 s of the last line: not logged again
    expect(lines).toHaveLength(1);
    now += 10_000;
    await g.fetch("u");
    expect(lines[1]).toMatch(/^\[dbGuard\] refused, breaker open: active=0 waiting=0 open=true .*refusedBreaker=2$/);
    for (const l of lines) expect(l).not.toMatch(/example|hiring|tenant|secret/);
  });

  it("logs a request that waited long for a slot", async () => {
    let now = 0;
    const lines: string[] = [];
    let release!: () => void;
    const base = vi.fn(() => new Promise<Response>((ok) => (release = () => ok(new Response("", { status: 200 })))));
    const g = createDbGuard({ maxConcurrent: 1 }, base as unknown as typeof fetch, () => now, (l) => lines.push(l));
    const first = g.fetch("a");
    const second = g.fetch("b");
    await Promise.resolve();
    now = 2_500;
    release();
    await first;
    await Promise.resolve();
    release();
    await second;
    expect(lines).toEqual([expect.stringMatching(/^\[dbGuard\] waited 2500 ms for a slot: active=1 waiting=0 /)]);
  });
});

describe("characters Postgres can't keep", () => {
  const sent = (v: unknown) => JSON.parse(storableJson(JSON.stringify(v)));
  it("half an emoji becomes the replacement character and a NUL goes, so one title can't stop a whole save", () => {
    expect(sent({ t: "Diwali run 🎉".slice(0, -1), n: "a\u0000b" })).toEqual({ t: "Diwali run \ufffd", n: "ab" });
    expect(sent(["\udf89 party", "\ud83c\ud83c\udf89"])).toEqual(["\ufffd party", "\ufffd🎉"]);
  });
  it("whole emoji, escaped pairs and text that spells an escape out are sent as they were", () => {
    for (const body of [JSON.stringify({ t: "🎉 नमस्ते", s: "C:\\ud83d \\u0000" }), '{"t":"\\ud83c\\udf89"}']) expect(storableJson(body)).toBe(body);
  });
  it("every request's body goes through it", async () => {
    const base = vi.fn(async () => ok());
    await createDbGuard({}, base as unknown as typeof fetch).fetch("https://db.example/rest", { method: "POST", body: JSON.stringify({ t: "\ud83c" }) });
    expect((base.mock.calls as unknown as [string, RequestInit][])[0][1].body).toBe('{"t":"\\ufffd"}');
  });
});
