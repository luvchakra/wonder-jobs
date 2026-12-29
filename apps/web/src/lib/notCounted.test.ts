import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isNotCounted, takeCountChoice, visitorMark } from "./notCounted";

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  vi.stubGlobal("navigator", { webdriver: false });
});
afterEach(() => vi.unstubAllGlobals());

it("counts a browser unless its owner said not to, and the link can undo it", () => {
  expect(visitorMark()).toBe("1");
  takeCountChoice("?count=off");
  expect([isNotCounted(), visitorMark()]).toEqual([true, "ours"]);
  takeCountChoice("?search=yoga");
  expect(visitorMark()).toBe("ours");
  takeCountChoice("?count=on");
  expect(visitorMark()).toBe("1");
});
it("never counts a browser run by a program", () => {
  vi.stubGlobal("navigator", { webdriver: true });
  expect(visitorMark()).toBe("ours");
});
it("still searches when storage is blocked", () => {
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } });
  takeCountChoice("?count=off");
  expect(visitorMark()).toBe("1");
});
