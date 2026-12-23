import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { soundOf } from "./lessonAudio";

const film = readFileSync(join(__dirname, "fixtures", "lesson.mp4"));

describe("a lesson's sound on its own", () => {
  it("is an MP4 with the sound track and no picture", () => {
    const sound = soundOf(film)!;
    expect(sound.toString("latin1", 4, 12)).toBe("ftypM4A ");
    expect(sound.includes("mp4a")).toBe(true);
    expect(sound.includes("soun")).toBe(true);
    expect(sound.includes("vide")).toBe(false);
    expect(sound.includes("avc1")).toBe(false);
    expect(sound.length).toBeLessThan(film.length);
  });
  it("points at its own sound: every sample is there, and nothing after it", () => {
    const sound = soundOf(film)!;
    const stsz = sound.indexOf("stsz") + 4;
    const count = sound.readUInt32BE(stsz + 8);
    let bytes = 0;
    for (let i = 0; i < count; i++) bytes += sound.readUInt32BE(stsz + 12 + i * 4);
    const stco = sound.indexOf("stco") + 4;
    expect(sound.readUInt32BE(stco + 8) + bytes).toBe(sound.length);
  });
  it("gives nothing for a file it can't read", () => {
    expect(soundOf(Buffer.from("not a film"))).toBeNull();
    expect(soundOf(film.subarray(0, 4000))).toBeNull();
  });
});
