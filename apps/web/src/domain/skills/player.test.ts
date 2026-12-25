import { describe, expect, it } from "vitest";
import { cueAt, DEFAULT_PREFS, keyAction, parseCues, parsePrefs, stepSpeed } from "./player";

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
  it("starts with sound unless the learner muted", () => {
    expect(parsePrefs(JSON.stringify({ volume: 0, muted: false }))).toMatchObject({ volume: 1, muted: false });
    expect(parsePrefs(JSON.stringify({ volume: 0, muted: true }))).toMatchObject({ volume: 0, muted: true });
    expect(parsePrefs(JSON.stringify({ volume: 0.4, muted: false }))).toMatchObject({ volume: 0.4, muted: false });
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
  it("reads captions with their times", () => {
    const cues = parseCues("WEBVTT\n\nNOTE a note\n\n1\n00:00.000 --> 00:02.500 align:center\nHello <b>there</b>\nR&amp;D\n\n01:00:01.000 --> 01:00:02.000\nLater\n");
    expect(cues).toEqual([
      { from: 0, to: 2.5, text: "Hello there\nR&D" },
      { from: 3601, to: 3602, text: "Later" },
    ]);
    expect(cueAt(cues, 1)).toBe("Hello there\nR&D");
    expect(cueAt(cues, 2.5)).toBe("");
    expect(parseCues(null)).toEqual([]);
  });
});
