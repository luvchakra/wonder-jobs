/** A written lesson in Skill Up: its text and pictures as data, so the server sends plain JSON and nothing in it can run. */

/** One step of a circuit drawing, left to right. A number is a wire, counted from 0. */
export type CircuitStep = { gate: string; on: number } | { cnot: [control: number, target: number] } | { measure: number };

export type ReadingBlock =
  /** A paragraph. In any text, **bold** and `code` are marked this way. */
  | string
  | { h: string }
  | { list: string[]; ordered?: boolean }
  | { formula: string }
  /** `out` is what the code prints when run. */
  | { code: string; out?: string }
  /** The first row is the header. */
  | { table: string[][] }
  /** Chances of each result, 0 to 1. */
  | { bars: [label: string, chance: number][]; caption: string }
  /** States as arrows on the Bloch sphere, angles in degrees. */
  | { bloch: { label: string; theta: number; phi: number }[]; caption: string }
  | { circuit: { wires: string[]; steps: CircuitStep[] }; caption: string };

export interface Reading {
  blocks: ReadingBlock[];
  /** Questions to try before showing the answer. */
  checks: { q: string; a: string }[];
}

/** The text split at its **bold** and `code` marks. */
export function inline(text: string): { text: string; as?: "b" | "code" }[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter(Boolean)
    .map((t) => (/^\*\*[^*]+\*\*$/.test(t) ? { text: t.slice(2, -2), as: "b" as const } : /^`[^`]+`$/.test(t) ? { text: t.slice(1, -1), as: "code" as const } : { text: t }));
}

/** Which layer each step of a circuit goes in, from 0: as far left as its wires allow, so gates on different wires share one. */
export function layersOf(steps: readonly CircuitStep[]): number[] {
  const free: number[] = [];
  return steps.map((s) => {
    const ends = "gate" in s ? [s.on] : "cnot" in s ? s.cnot : [s.measure];
    const [from, to] = [Math.min(...ends), Math.max(...ends)];
    // A link crosses every wire between its two ends.
    const wires = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    const at = Math.max(...wires.map((w) => free[w] ?? 0));
    for (const w of wires) free[w] = at + 1;
    return at;
  });
}

const textOf = (b: ReadingBlock): string =>
  typeof b === "string" ? b : "h" in b ? b.h : "list" in b ? b.list.join(" ") : "formula" in b ? b.formula : "code" in b ? `${b.code} ${b.out ?? ""}` : "table" in b ? b.table.flat().join(" ") : b.caption;

/** How long a written lesson takes, at 120 words a minute: half a story's pace, since there is code and notation to follow. */
export function readingSeconds(r: Reading): number {
  const words = [...r.blocks.map(textOf), ...r.checks.map((c) => `${c.q} ${c.a}`)].join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(60, Math.ceil(words / 2 / 30) * 30);
}
