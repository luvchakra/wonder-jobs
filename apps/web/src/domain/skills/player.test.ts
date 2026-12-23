import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, keyAction, parsePrefs, stepSpeed } from "./player";

describe("lesson player rules", () => {
  it("steps the speed within the list", () => {
    expect(stepSpeed(1, 1)).toBe(1.25);
    expect(stepSpeed(1, -1)).toBe(0.75);
    expect(stepSpeed(2, 1)).toBe(2);
    expect(stepSpeed(0.25, -1)).toBe(0.25);
  });
  it("keeps good saved choices and drops odd ones", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("{not json")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("null")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ speed: 1.5, captions: false, volume: 7, captionSize: "huge", muted: "yes" }))).toEqual({ ...DEFAULT_PREFS, speed: 1.5, captions: false });
  });
  it("answers YouTube's shortcuts", () => {
    expect(keyAction({ key: "k" }, "other")).toEqual({ do: "toggle" });
    expect(keyAction({ key: "J" }, "page")).toEqual({ do: "seek", by: -10 });
    expect(keyAction({ key: "7" }, "page")).toEqual({ do: "jump", to: 0.7 });
    expect(keyAction({ key: "N", shiftKey: true }, "page")).toEqual({ do: "next" });
    expect(keyAction({ key: "n" }, "page")).toBeNull();
    expect(keyAction({ key: ">", shiftKey: true }, "page")).toEqual({ do: "speed", dir: 1 });
  });
  it("leaves the browser's and the page's own keys alone", () => {
    expect(keyAction({ key: "f", ctrlKey: true }, "player")).toBeNull();
    expect(keyAction({ key: "c", metaKey: true }, "page")).toBeNull();
    expect(keyAction({ key: " " }, "other")).toBeNull();
    expect(keyAction({ key: "ArrowDown" }, "page")).toBeNull();
    expect(keyAction({ key: "ArrowDown" }, "player")).toEqual({ do: "volume", by: -0.05 });
  });
});
