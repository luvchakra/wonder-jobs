import { describe, expect, it } from "vitest";
import { inline, layersOf, type ReadingBlock } from "@/domain/skills/reading";
import { courseKind, lessonsOf, needsVideos } from "@/domain/skills/courses";
import { COURSES } from "./courses";
import { listed, readingOf } from "./written";
import { WRITTEN_COURSES } from "./written/index";

const readings = WRITTEN_COURSES.flatMap((c) => c.modules.flatMap((m) => m.lessons.map((l) => ({ at: `${c.slug}/${l.id}`, ...l.reading }))));
const blocks = readings.flatMap((r) => r.blocks.map((b) => ({ at: r.at, b })));
const has = <K extends string>(b: ReadingBlock, k: K): b is Extract<ReadingBlock, Record<K, unknown>> => typeof b === "object" && k in b;

describe("written courses", () => {
  it("are listed without their text, which is found by course and lesson", () => {
    for (const w of WRITTEN_COURSES) {
      const c = COURSES.find((x) => x.slug === w.slug)!;
      // Every lesson can be read, so the course opens without the video storage; those with a video play it first.
      expect(needsVideos(c)).toBe(false);
      expect(courseKind(c)).toBe(w.slug === "quantum-gates-and-entanglement" ? "both" : "read");
      expect(c).toEqual(listed(w));
      expect(JSON.stringify(c)).not.toContain("blocks");
      for (const l of lessonsOf(c)) expect(readingOf(WRITTEN_COURSES, c.slug, l.id)?.blocks.length).toBeGreaterThan(3);
    }
    expect(readingOf(WRITTEN_COURSES, "quantum-computing-basics", "9.9")).toBeUndefined();
    expect(readingOf(WRITTEN_COURSES, "iam-season-1", "1.1")).toBeUndefined();
  });

  it("every lesson has questions, each with an answer", () => {
    for (const r of readings) {
      expect(r.checks.length, r.at).toBeGreaterThan(1);
      for (const c of r.checks) expect(c.q && c.a, r.at).toBeTruthy();
    }
  });

  it("tables are even, chances add up to 1, and circuits stay on their wires", () => {
    for (const { at, b } of blocks) {
      if (has(b, "table")) for (const row of b.table) expect(row.length, at).toBe(b.table[0].length);
      if (has(b, "bars")) expect(b.bars.reduce((n, [, c]) => n + c, 0), at).toBeCloseTo(1);
      if (has(b, "circuit")) for (const s of b.circuit.steps) for (const w of "gate" in s ? [s.on] : "cnot" in s ? s.cnot : [s.measure]) expect(b.circuit.wires[w], at).toBeDefined();
    }
  });

  it("draws gates that can run together in one layer, and makes a two-qubit gate wait for both", () => {
    expect(layersOf([{ gate: "H", on: 0 }, { gate: "X", on: 1 }, { cnot: [0, 1] }, { gate: "Z", on: 0 }])).toEqual([0, 0, 1, 2]);
    expect(layersOf([{ cnot: [2, 0] }, { measure: 1 }])).toEqual([0, 1]);
  });

  it("splits **bold** and `code`, and leaves a formula's signs alone", () => {
    expect(inline("A **bit** is `0`.")).toEqual([{ text: "A " }, { text: "bit", as: "b" }, { text: " is " }, { text: "0", as: "code" }, { text: "." }]);
    expect(inline("2 * 3 * 4")).toEqual([{ text: "2 * 3 * 4" }]);
  });
});
