import { afterEach, describe, expect, it, vi } from "vitest";
import { USER_COOKIE } from "./config";
import { forgetLocalCopy, signOutEverywhere } from "./browser";

function memoryStorage(entries: Record<string, string>) {
  const m = new Map(Object.entries(entries));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    keys: () => [...m.keys()].sort(),
  };
}

/** A browser cookie jar as far as document.cookie goes: writes set or (Max-Age=0) delete one cookie. */
function cookieJar(initial: Record<string, string>) {
  const jar = new Map(Object.entries(initial));
  return {
    get cookie() {
      return [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ");
    },
    set cookie(line: string) {
      const [pair, ...attrs] = line.split("; ");
      const [k, v] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
      if (attrs.some((a) => /^Max-Age=0$/i.test(a) || /^Expires=Thu, 01 Jan 1970/i.test(a))) jar.delete(k);
      else jar.set(k, decodeURIComponent(v));
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("signing out forgets this account's local copy (WJ-1035)", () => {
  it("removes only the keys namespaced to the given accounts", () => {
    const s = memoryStorage({ "u-a:wj.career": "a", "u-a:wj.jobs": "a", "u-b:wj.career": "b", "wj.theme": "dark" });
    forgetLocalCopy(s, ["u-a"]);
    expect(s.keys()).toEqual(["u-b:wj.career", "wj.theme"]);
  });

  it("clears the signed-in account's keys even when the app didn't know its user yet", async () => {
    const s = memoryStorage({ "u-a:wj.e2e.secret": "belongs-to-A", "u-b:wj.career": "b" });
    vi.stubGlobal("localStorage", s);
    vi.stubGlobal("document", cookieJar({ [USER_COOKIE]: "u-a" }));
    vi.stubGlobal("location", { protocol: "https:" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    await signOutEverywhere(null);
    expect(s.keys()).toEqual(["u-b:wj.career"]);
    expect(document.cookie).not.toContain(USER_COOKIE);
  });
});
