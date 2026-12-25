import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sameJson } from "@/domain/state/merge";

type Doc = { state: { state: Record<string, unknown>; version: number }; version: number; updatedAt: string };

/** The account on the server, answering as /api/state does. */
let account: Record<string, Doc>;
let puts = 0;
let offline = false;
/** The next save lands, but the connection drops before its answer arrives. */
let loseAnswer = false;
async function api(_url: string, init?: RequestInit) {
  if (offline) throw new TypeError("offline");
  if (!init?.method || init.method === "GET") return Response.json({ docs: structuredClone(account) });
  puts++;
  const { docs, versions } = JSON.parse(init.body as string) as { docs: Record<string, Doc["state"]>; versions: Record<string, number> };
  const saved: Record<string, unknown> = {};
  const conflicts: Record<string, Doc> = {};
  for (const [n, state] of Object.entries(docs)) {
    const now = account[n];
    if (now && now.version !== versions[n] && !sameJson(now.state, state)) conflicts[n] = structuredClone(now);
    else saved[n] = account[n] = { state, version: (now?.version ?? 0) + 1, updatedAt: "" };
  }
  if (loseAnswer) {
    loseAnswer = false;
    throw new TypeError("connection dropped");
  }
  return Response.json({ saved, conflicts });
}

function storage() {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
}

/** One browser: its own storage, its own copy of the sync code and one store on it, as a page has. */
async function open(ls: ReturnType<typeof storage>) {
  vi.resetModules();
  const at = <T>(fn: () => T): T => (vi.stubGlobal("localStorage", ls), fn());
  vi.stubGlobal("localStorage", ls);
  const { create } = await import("zustand");
  const { persist } = await import("zustand/middleware");
  const sync = await import("./remoteStorage");
  type S = { saved: Record<string, string>; name: string; note?: string };
  const store = create<S>()(persist(() => ({ saved: {}, name: "" }) as S, { name: "wj.m.events", storage: sync.createRemoteStorage(), skipHydration: true, version: 1 }));
  sync.onRemoteChange(() => void store.persist.rehydrate());
  await store.persist.rehydrate();
  return {
    state: () => store.getState(),
    set: (p: Partial<S> | ((s: S) => Partial<S>)) => at(() => store.setState(p)),
    save: async () => {
      vi.stubGlobal("localStorage", ls);
      await sync.flushRemote(false);
    },
    settle: async () => {
      vi.stubGlobal("localStorage", ls);
      await vi.advanceTimersByTimeAsync(5000);
    },
  };
}

beforeEach(() => {
  puts = 0;
  offline = false;
  loseAnswer = false;
  account = { "wj.m.events": { state: { state: { saved: { a: "1" }, name: "Sam", note: "n" }, version: 1 }, version: 7, updatedAt: "" } };
  vi.useFakeTimers();
  vi.stubGlobal("fetch", vi.fn(api));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const stored = () => account["wj.m.events"].state.state;

it("both devices open: what each changed is kept, on the account and on the device that saved last", async () => {
  const laptop = await open(storage());
  const phone = await open(storage());
  phone.set((s) => ({ saved: { ...s.saved, p: "2" }, note: undefined }));
  await phone.save();
  laptop.set((s) => ({ saved: { l: "3", ...Object.fromEntries(Object.entries(s.saved).filter(([k]) => k !== "a")) } }));
  await laptop.save();
  expect(stored()).toEqual({ saved: { p: "2", l: "3" }, name: "Sam" });
  expect(laptop.state()).toMatchObject({ saved: { p: "2", l: "3" }, note: undefined });
  // The note the phone removed doesn't come back with the laptop's next save.
  laptop.set({ name: "Sam Rao" });
  await laptop.save();
  expect(stored()).toEqual({ saved: { p: "2", l: "3" }, name: "Sam Rao" });
  // And the phone, still on its older copy, keeps the laptop's.
  phone.set({ note: "back" });
  await phone.save();
  expect(stored()).toEqual({ saved: { p: "2", l: "3" }, name: "Sam Rao", note: "back" });
});

it("changes made offline are merged with the other device's after the page is opened again", async () => {
  const ls = storage();
  const phone = await open(ls);
  offline = true;
  phone.set((s) => ({ saved: { ...s.saved, p: "2" } }));
  await phone.save();
  offline = false;
  const laptop = await open(storage());
  laptop.set({ saved: { l: "3" } }); // removes a, adds l
  await laptop.save();
  const again = await open(ls);
  await again.settle();
  expect(stored()).toEqual({ saved: { p: "2", l: "3" }, name: "Sam", note: "n" });
  expect(again.state().saved).toEqual({ p: "2", l: "3" });
});

it("a change made while a merge's own save is under way isn't lost, and one with no conflict takes one request", async () => {
  const laptop = await open(storage());
  laptop.set({ name: "One" });
  await laptop.save();
  expect(puts).toBe(1);
  account["wj.m.events"] = { state: { state: { ...stored(), saved: { a: "1", p: "2" } }, version: 1 }, version: 9, updatedAt: "" };
  laptop.set({ name: "Two" });
  const saving = laptop.save();
  laptop.set((s) => ({ saved: { ...s.saved, l: "3" } }));
  await saving;
  await laptop.settle();
  expect(stored()).toMatchObject({ name: "Two", saved: { a: "1", p: "2", l: "3" } });
});

it("a new device that couldn't read the account never saves its blanks over it", async () => {
  offline = true;
  const phone = await open(storage());
  expect(phone.state().name).toBe("");
  offline = false;
  phone.set({ saved: { p: "2" } });
  await phone.save();
  expect(stored()).toEqual({ saved: { a: "1", p: "2" }, name: "Sam", note: "n" });
  expect(phone.state().name).toBe("Sam");
});

it("something added in a save whose answer was lost, then removed, doesn't come back", async () => {
  const phone = await open(storage());
  loseAnswer = true;
  phone.set((s) => ({ saved: { ...s.saved, x: "2" } }));
  await phone.save();
  expect(stored().saved).toEqual({ a: "1", x: "2" }); // it had landed
  offline = true;
  phone.set({ name: "Sam Rao" });
  await phone.save();
  offline = false;
  phone.set({ saved: { a: "1" } });
  await phone.save();
  expect(stored()).toEqual({ saved: { a: "1" }, name: "Sam Rao", note: "n" });
  expect(phone.state().saved).toEqual({ a: "1" });
});
