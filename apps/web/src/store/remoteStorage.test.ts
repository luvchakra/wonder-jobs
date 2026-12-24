import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRemoteStorage, createRemoteStorage, flushRemote, onRemoteChange, pendingWrites } from "./remoteStorage";

type Call = { url: string; method: string; body?: string };

/** What /api/state answers to a save it took. */
const savedAll = (init?: RequestInit) => {
  const { docs, versions } = JSON.parse(init!.body as string) as { docs: object; versions: Record<string, number> };
  return new Response(JSON.stringify({ saved: Object.fromEntries(Object.keys(docs).map((n) => [n, { version: Math.max(versions[n], 0) + 1 }])) }), { status: 200 });
};

function fakeFetch(calls: Call[], docs: Record<string, unknown> = {}) {
  return async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
    if (method === "GET") return new Response(JSON.stringify({ docs }), { status: 200 });
    return savedAll(init);
  };
}

/** Minimal localStorage for the node test environment. */
function memoryLocalStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

describe("remoteStorage", () => {
  const calls: Call[] = [];
  beforeEach(() => {
    calls.length = 0;
    vi.stubGlobal("localStorage", memoryLocalStorage());
    __resetRemoteStorage();
    vi.useFakeTimers();
    vi.stubGlobal("fetch", fakeFetch(calls, { "wj.ui": { state: { state: { fromServer: true }, version: 1 }, version: 3, updatedAt: "2026-01-01T00:00:00Z" } }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("first visit: one batched GET serves every store", async () => {
    const ui = createRemoteStorage<{ fromServer: boolean }>();
    const career = createRemoteStorage<{ name: string }>();
    const [a, b] = await Promise.all([ui.getItem("wj.ui"), career.getItem("wj.career")]);
    expect(a).toEqual({ state: { fromServer: true }, version: 1 });
    expect(b).toBeNull();
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(1);
    expect(calls[0].url).toBe("/api/state");
    // cached locally for the next load
    expect(JSON.parse(localStorage.getItem("wj.ui")!)).toEqual({ state: { fromServer: true }, version: 1 });
  });

  it("a copy the browser has no room for doesn't leave the older one to come back and win after a reload", async () => {
    const key = "wj.jobs";
    localStorage.setItem(key, JSON.stringify({ state: { order: [] }, version: 1 }));
    const jobs = createRemoteStorage<{ order: string[] }>();
    jobs.getItem(key);
    const set = localStorage.setItem;
    localStorage.setItem = (k: string, v: string) => {
      if (k === key) throw new DOMException("full", "QuotaExceededError");
      set(k, v);
    };
    jobs.setItem(key, { state: { order: ["found"] }, version: 1 });
    // The page goes away before the save lands anywhere it can confirm.
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
    await flushRemote();
    expect(await jobs.getItem(key)).toEqual({ state: { order: ["found"] }, version: 1 });

    __resetRemoteStorage();
    calls.length = 0;
    vi.stubGlobal("fetch", fakeFetch(calls, { [key]: { state: { state: { order: ["found"] }, version: 1 }, version: 2, updatedAt: "2026-01-01T00:00:00Z" } }));
    expect(await createRemoteStorage<{ order: string[] }>().getItem(key)).toEqual({ state: { order: ["found"] }, version: 1 });
    await vi.runAllTimersAsync();
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  it("while the privacy notice isn't accepted, a new device neither reads as empty nor saves over the account's copy", async () => {
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method ?? "GET" });
      return new Response("{}", { status: 428 });
    });
    const career = createRemoteStorage<{ name: string }>();
    let answered = false;
    void Promise.resolve(career.getItem("wj.career")).then(() => (answered = true));
    await vi.advanceTimersByTimeAsync(0);
    career.setItem("wj.career", { state: { name: "" }, version: 1 });
    await vi.runAllTimersAsync();
    expect(answered).toBe(false);
    expect(localStorage.getItem("wj.career")).toBeNull();
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  it("a change refused because the notice changed is kept and sent after accepting", async () => {
    localStorage.setItem("wj.career", JSON.stringify({ state: { name: "Before" }, version: 1 }));
    const career = createRemoteStorage<{ name: string }>();
    career.getItem("wj.career");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 428 }));
    career.setItem("wj.career", { state: { name: "After" }, version: 1 });
    await vi.runAllTimersAsync();

    __resetRemoteStorage();
    vi.stubGlobal("fetch", fakeFetch(calls, { "wj.career": { state: { state: { name: "Before" }, version: 1 }, version: 1, updatedAt: "2026-01-01T00:00:00Z" } }));
    createRemoteStorage<{ name: string }>().getItem("wj.career");
    await vi.runAllTimersAsync();
    expect(calls.find((c) => c.method === "PUT")?.body).toContain("After");
  });

  it("returns the local copy synchronously and revalidates in the background", async () => {
    localStorage.setItem("wj.ui", JSON.stringify({ state: { local: true }, version: 1 }));
    const changed: string[] = [];
    onRemoteChange((n) => changed.push(n));
    const ui = createRemoteStorage<{ local?: boolean; fromServer?: boolean }>();
    const v = ui.getItem("wj.ui");
    expect(v).toEqual({ state: { local: true }, version: 1 }); // not a promise
    await vi.advanceTimersByTimeAsync(0);
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(1);
    // the server copy differed → local replaced and the store told to re-read
    expect(changed).toEqual(["wj.ui"]);
    expect(ui.getItem("wj.ui")).toEqual({ state: { fromServer: true }, version: 1 });
    expect(calls.filter((c) => c.method === "GET")).toHaveLength(1); // still one request
  });

  it("coalesces writes across stores into one batched PUT and drops no-op writes", async () => {
    const ui = createRemoteStorage<{ a: number }>();
    const career = createRemoteStorage<{ b: number }>();
    ui.setItem("wj.ui", { state: { a: 1 }, version: 1 });
    ui.setItem("wj.ui", { state: { a: 2 }, version: 1 });
    career.setItem("wj.career", { state: { b: 1 }, version: 1 });
    expect(pendingWrites().sort()).toEqual(["wj.career", "wj.ui"]);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2000);
    const puts = calls.filter((c) => c.method === "PUT");
    expect(puts).toHaveLength(1);
    expect(JSON.parse(puts[0].body!)).toEqual({ docs: { "wj.ui": { state: { a: 2 }, version: 1 }, "wj.career": { state: { b: 1 }, version: 1 } }, versions: { "wj.ui": -1, "wj.career": -1 } });
    expect(pendingWrites()).toEqual([]);
    // identical value again → nothing serialized, nothing sent
    ui.setItem("wj.ui", { state: { a: 2 }, version: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
  });

  it("a large store changing constantly (a search's progress) is sent in batches, yet within ten seconds", async () => {
    const big = createRemoteStorage<{ n: number; pad: string }>();
    const pad = "x".repeat(150_000);
    big.setItem("wj.workflow", { state: { n: 0, pad }, version: 1 });
    await vi.advanceTimersByTimeAsync(5000); // first write: it's not known to be large yet
    const before = calls.filter((c) => c.method === "PUT").length;
    for (let i = 1; i <= 30; i++) {
      big.setItem("wj.workflow", { state: { n: i, pad }, version: 1 });
      await vi.advanceTimersByTimeAsync(1000);
    }
    await vi.advanceTimersByTimeAsync(5000); // the last batch, once the changes stop
    const puts = calls.filter((c) => c.method === "PUT").length - before;
    // Thirty changes, one a second: a few batched saves, not thirty — and never more than ten seconds apart.
    expect(puts).toBeGreaterThanOrEqual(3);
    expect(puts).toBeLessThanOrEqual(5);
  });

  it("flushRemote sends pending writes immediately with keepalive", async () => {
    const jobs = createRemoteStorage<{ saved: object }>();
    jobs.setItem("wj.jobs", { state: { saved: {} }, version: 1 });
    flushRemote(true);
    await vi.advanceTimersByTimeAsync(0);
    const put = calls.find((c) => c.method === "PUT");
    expect(put).toBeTruthy();
    expect(JSON.parse(put!.body!).docs["wj.jobs"]).toEqual({ state: { saved: {} }, version: 1 });
    expect(pendingWrites()).toEqual([]);
  });

  it("flushRemote's promise resolves only once the write actually lands, so a caller can await it before doing something irreversible", async () => {
    // Regression for a real bug: signOutEverywhere wiped this account's local storage and revoked its
    // session right after a store write (e.g. completeOnboarding), with no way to know the still-debounced
    // write had reached the server first. If a caller wipes state right after calling flushRemote without
    // awaiting it, the write is lost — this proves the returned promise only settles once the PUT resolves.
    const career = createRemoteStorage<{ onboarded: boolean }>();
    career.setItem("wj.career", { state: { onboarded: true }, version: 1 });
    const flushed = flushRemote(false);
    let resolved = false;
    void flushed.then(() => {
      resolved = true;
    });
    // The PUT hasn't gone out yet (still inside the SERIALIZE_MS debounce that flushRemote's own
    // synchronous serializePending() call skips ahead of, but the fetch itself is still an async microtask).
    await Promise.resolve();
    expect(resolved).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    await flushed;
    expect(resolved).toBe(true);
    expect(calls.some((c) => c.method === "PUT" && JSON.parse(c.body!).docs["wj.career"]?.state?.onboarded === true)).toBe(true);
  });

  it("migrates local-only stores up when the server has nothing yet", async () => {
    vi.stubGlobal("fetch", fakeFetch(calls, {}));
    localStorage.setItem("wj.automation", JSON.stringify({ state: { policy: {} }, version: 1 }));
    const automation = createRemoteStorage<{ policy: object }>();
    expect(automation.getItem("wj.automation")).toEqual({ state: { policy: {} }, version: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    const put = calls.find((c) => c.method === "PUT");
    expect(put).toBeTruthy();
    expect(Object.keys(JSON.parse(put!.body!).docs)).toEqual(["wj.automation"]);
  });

  it("unsynced local edits are merged with the server copy, shown and pushed", async () => {
    localStorage.setItem("wj.ui", JSON.stringify({ state: { offlineEdit: true }, version: 1 }));
    localStorage.setItem("wj.sync.dirty", JSON.stringify(["wj.ui"]));
    const changed: string[] = [];
    onRemoteChange((n) => changed.push(n));
    const ui = createRemoteStorage<{ offlineEdit: boolean }>();
    ui.getItem("wj.ui");
    await vi.advanceTimersByTimeAsync(2000);
    expect(changed).toEqual(["wj.ui"]);
    const put = calls.find((c) => c.method === "PUT");
    expect(JSON.parse(put!.body!).docs["wj.ui"]).toEqual({ state: { offlineEdit: true, fromServer: true }, version: 1 });
    expect(JSON.parse(localStorage.getItem("wj.sync.dirty")!)).toEqual([]);
  });

  it("a write made while the page's first GET is still in flight is never replaced by that GET's older copy", async () => {
    // The GET was issued at page start (before this write); it answers only after the write has been pushed
    // and its dirty mark cleared — so its copy of wj.career predates the write and must not win.
    let answer!: (r: Response) => void;
    const slowGet = new Promise<Response>((r) => (answer = r));
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      if (method === "GET") return slowGet;
      return savedAll(init);
    });
    localStorage.setItem("wj.career", JSON.stringify({ state: { savedResumes: [] }, version: 1 }));
    const changed: string[] = [];
    onRemoteChange((n) => changed.push(n));
    const career = createRemoteStorage<{ savedResumes: string[] }>();
    career.getItem("wj.career");
    career.setItem("wj.career", { state: { savedResumes: ["r1"] }, version: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem("wj.sync.dirty")!)).toEqual([]);
    answer(new Response(JSON.stringify({ docs: { "wj.career": { state: { state: { savedResumes: [] }, version: 1 }, version: 1, updatedAt: "2026-01-01T00:00:00Z" } } }), { status: 200 }));
    await vi.advanceTimersByTimeAsync(2000);
    expect(changed).toEqual([]);
    expect(JSON.parse(localStorage.getItem("wj.career")!)).toEqual({ state: { savedResumes: ["r1"] }, version: 1 });
    expect(career.getItem("wj.career")).toEqual({ state: { savedResumes: ["r1"] }, version: 1 });
  });

  it("a store changed while its save is in flight stays unsynced, so the next page load keeps the newer copy", async () => {
    // Regression (E2E nightly, 2026-10-21): a saved résumé vanished. A save of wj.career was in flight when the
    // résumé was saved; when that older save landed it cleared the dirty mark, the page then went away, and the
    // next load let the server's copy (without the résumé) replace the local one.
    let land!: () => void;
    let first = true;
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined });
      if (method === "GET") return new Response(JSON.stringify({ docs: {} }), { status: 200 });
      if (first) {
        first = false;
        await new Promise<void>((r) => (land = r));
      }
      return savedAll(init);
    });
    const career = createRemoteStorage<{ savedResumes: string[] }>();
    career.setItem("wj.career", { state: { savedResumes: [] }, version: 1 });
    await vi.advanceTimersByTimeAsync(1100); // serialized and its save is now in flight
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(1);
    career.setItem("wj.career", { state: { savedResumes: ["r1"] }, version: 1 });
    await vi.advanceTimersByTimeAsync(200); // the newer copy is written locally, not yet sent
    land();
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(localStorage.getItem("wj.sync.dirty")!)).toEqual(["wj.career"]);
    expect(JSON.parse(localStorage.getItem("wj.career")!)).toEqual({ state: { savedResumes: ["r1"] }, version: 1 });

    // The next page load: the server still has the older copy, and the local one wins.
    __resetRemoteStorage();
    calls.length = 0;
    vi.stubGlobal("fetch", fakeFetch(calls, { "wj.career": { state: { state: { savedResumes: [] }, version: 1 }, version: 2, updatedAt: "2026-01-01T00:00:00Z" } }));
    const changed: string[] = [];
    onRemoteChange((n) => changed.push(n));
    const next = createRemoteStorage<{ savedResumes: string[] }>();
    expect(next.getItem("wj.career")).toEqual({ state: { savedResumes: ["r1"] }, version: 1 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(changed).toEqual([]);
    expect(JSON.parse(localStorage.getItem("wj.career")!)).toEqual({ state: { savedResumes: ["r1"] }, version: 1 });
    const put = calls.find((c) => c.method === "PUT");
    expect(JSON.parse(put!.body!).docs["wj.career"]).toEqual({ state: { savedResumes: ["r1"] }, version: 1 });
  });

  it("a page going away sends small stores with keepalive and a large one separately, keeping it unsynced if it doesn't land", async () => {
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: typeof init?.body === "string" ? init.body : undefined, keepalive: init?.keepalive } as Call);
      if (method === "PUT" && !init?.keepalive) throw new TypeError("cancelled with the page");
      return savedAll(init);
    });
    const career = createRemoteStorage<{ savedResumes: string[] }>();
    const jobs = createRemoteStorage<{ big: string }>();
    career.setItem("wj.career", { state: { savedResumes: ["r1"] }, version: 1 });
    jobs.setItem("wj.jobs", { state: { big: "x".repeat(120_000) }, version: 1 });
    await flushRemote(true);
    const puts = calls.filter((c) => c.method === "PUT") as (Call & { keepalive?: boolean })[];
    expect(puts).toHaveLength(2);
    const small = puts.find((p) => p.keepalive)!;
    expect(Object.keys(JSON.parse(small.body!).docs)).toEqual(["wj.career"]);
    expect(small.body!.length).toBeLessThan(64_000);
    expect(Object.keys(JSON.parse(puts.find((p) => !p.keepalive)!.body!).docs)).toEqual(["wj.jobs"]);
    expect(JSON.parse(localStorage.getItem("wj.sync.dirty")!)).toEqual(["wj.jobs"]);
  });
});
