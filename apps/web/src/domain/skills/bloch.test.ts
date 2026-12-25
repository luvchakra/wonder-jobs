import { describe, expect, it } from "vitest";
import { EMPTY, MAX_STEPS, PRESETS, amplitude, applyStep, arrow, circuit, effectOf, explain, lengthOf, oddsOf, placeOf, readArrow, readState, resultOf, sceneOf, startState, stateAfter, type Circuit, type FixedGate, type QubitCount, type Step } from "./bloch";

const preset = (name: string) => PRESETS.find((p) => p.name === name)!;
const chances = (name: string) => Object.fromEntries(oddsOf(stateAfter(preset(name).n, preset(name).steps)).map((o) => [o.label, Math.round(o.chance * 100)]));
const read = (name: string) => readState(stateAfter(preset(name).n, preset(name).steps));
const one = (gate: FixedGate): Step => ({ gate, q: 0 });
const near = (v: readonly number[], w: readonly number[]) => v.forEach((x, i) => expect(x).toBeCloseTo(w[i], 10));
/** Plays to the end, a frame at a time. */
const played = (c: Circuit) => {
  for (let i = 0; i < 10_000 && c.pos < c.goal; i++) c = circuit(c, { do: "frame", ms: 16 });
  return c;
};

describe("gates", () => {
  // The textbook matrices, column by column: what each gate makes of |0⟩ and of |1⟩ (as [re, im] pairs).
  const r = Math.SQRT1_2;
  it.each<[FixedGate, number[], number[]]>([
    ["X", [0, 0, 1, 0], [1, 0, 0, 0]],
    ["Y", [0, 0, 0, 1], [0, -1, 0, 0]],
    ["Z", [1, 0, 0, 0], [0, 0, -1, 0]],
    ["H", [r, 0, r, 0], [r, 0, -r, 0]],
    ["S", [1, 0, 0, 0], [0, 0, 0, 1]],
    ["T", [1, 0, 0, 0], [0, 0, r, r]],
  ])("%s is its textbook matrix, phase included", (gate, zero, oneCol) => {
    const flat = (from: { re: number[]; im: number[] }) => {
      const s = applyStep(from, one(gate));
      return [s.re[0], s.im[0], s.re[1], s.im[1]];
    };
    near(flat(startState(1)), zero);
    near(flat({ re: [0, 1], im: [0, 0] }), oneCol);
  });

  it("turns the arrow the right way for RX, RY and RZ", () => {
    near(arrow(applyStep(startState(1), { gate: "RX", q: 0, degrees: 90 }), 0), [0, -1, 0]);
    near(arrow(applyStep(startState(1), { gate: "RY", q: 0, degrees: 90 }), 0), [1, 0, 0]);
    near(arrow(stateAfter(1, [one("H"), { gate: "RZ", q: 0, degrees: 90 }]), 0), [0, 1, 0]);
    // The course: RY 60° gives a 25% chance of 1.
    expect(oddsOf(applyStep(startState(1), { gate: "RY", q: 0, degrees: 60 }))[1].chance).toBeCloseTo(0.25, 10);
  });

  it("CNOT acts only where the control is 1, in Qiskit's right-to-left order", () => {
    const x = (q: number): Step => ({ gate: "X", q });
    expect(readState(stateAfter(2, [x(0)])).results).toEqual(["|01⟩"]);
    expect(readState(stateAfter(2, [x(0), { gate: "CNOT", control: 0, target: 1 }])).results).toEqual(["|11⟩"]);
    expect(readState(stateAfter(2, [x(1), { gate: "CNOT", control: 0, target: 1 }])).results).toEqual(["|10⟩"]);
    expect(readState(stateAfter(3, [x(0), { gate: "SWAP", control: 0, target: 2 }])).results).toEqual(["|100⟩"]);
  });

  it("CZ gives the same state whichever qubit is the control", () => {
    const plus: Step[] = [{ gate: "H", q: 0 }, { gate: "H", q: 1 }];
    const [a, b] = [stateAfter(2, [...plus, { gate: "CZ", control: 0, target: 1 }]), stateAfter(2, [...plus, { gate: "CZ", control: 1, target: 0 }])];
    near(a.re, b.re);
    near(a.re, [0.5, 0.5, 0.5, -0.5]);
  });

  it("keeps the odds adding up to 100% all the way through a turn", () => {
    const start = stateAfter(3, PRESETS[6].steps);
    for (const step of [one("H"), { gate: "CNOT", control: 2, target: 0 }, { gate: "CZ", control: 0, target: 1 }, { gate: "RY", q: 1, degrees: 75 }] as Step[])
      for (const t of [0, 0.3, 0.7, 1]) expect(oddsOf(applyStep(start, step, t)).reduce((sum, o) => sum + o.chance, 0)).toBeCloseTo(1, 10);
  });
});

describe("circuits to try", () => {
  it("Bell state: 00 and 11 half the time each, entangled", () => {
    expect(chances("Bell state")).toEqual({ "|00⟩": 50, "|01⟩": 0, "|10⟩": 0, "|11⟩": 50 });
    expect(read("Bell state").entangled).toBe(2);
    const s = stateAfter(2, preset("Bell state").steps);
    expect(lengthOf(arrow(s, 0))).toBeCloseTo(0, 10);
    expect(readArrow(arrow(s, 1)).says).toBe("Entangled fully");
  });
  it("Bell |Ψ+⟩: 01 and 10 half the time each, entangled", () => {
    expect(chances("Bell |Ψ+⟩")).toEqual({ "|00⟩": 0, "|01⟩": 50, "|10⟩": 50, "|11⟩": 0 });
    expect(read("Bell |Ψ+⟩").entangled).toBe(2);
  });
  it("Not entangled: four results at 25%, each qubit with its own arrow", () => {
    expect(chances("Not entangled")).toEqual({ "|00⟩": 25, "|01⟩": 25, "|10⟩": 25, "|11⟩": 25 });
    expect(read("Not entangled").entangled).toBe(0);
  });
  it("GHZ, H twice, H Z H and |+⟩ to |+i⟩", () => {
    expect(read("GHZ (3 qubits)")).toEqual({ results: ["|000⟩", "|111⟩"], entangled: 3 });
    expect(read("H twice").results).toEqual(["|0⟩"]);
    expect(read("H Z H").results).toEqual(["|1⟩"]);
    expect(placeOf(arrow(stateAfter(1, preset("|+⟩ to |+i⟩").steps), 0))).toBe("|+i⟩");
  });
});

describe("words", () => {
  it("calls slight entanglement entangled, and never shows its arrow at full length", () => {
    const s = stateAfter(2, [{ gate: "RY", q: 0, degrees: 15 }, { gate: "RY", q: 1, degrees: 15 }, { gate: "CZ", control: 0, target: 1 }]);
    expect(readState(s).entangled).toBe(2);
    expect(readArrow(arrow(s, 0))).toMatchObject({ kind: "entangled", length: 0.99 });
  });
  it("says definite and superposition for one qubit", () => {
    expect(readArrow([0, 0, 1]).says).toBe("Definite: always 0");
    expect(readArrow([0, 0, -1]).says).toBe("Definite: always 1");
    expect(readArrow([1, 0, 0]).says).toBe("Superposition");
  });
  it("writes amplitudes with a true minus and no rounding dust", () => {
    expect([amplitude(1, 1e-17), amplitude(-Math.SQRT1_2, 0), amplitude(0, -0.5), amplitude(0.5, -0.5)]).toEqual(["1", "−0.707", "−0.5i", "0.5 − 0.5i"]);
  });
  it("says what a step did", () => {
    const after = (n: QubitCount, ...steps: Step[]) => effectOf(stateAfter(n, steps.slice(0, -1)), stateAfter(n, steps));
    expect(after(1, one("H"))).toBe("This made a superposition of 2 possible results.");
    expect(after(1, one("H"), one("H"))).toBe("The parts interfered, and only |0⟩ is left.");
    expect(after(1, one("H"), one("Z"))).toBe("The odds did not change.");
    expect(after(2, ...preset("Bell state").steps)).toBe("Two qubits are now entangled.");
    expect(after(3, ...preset("GHZ (3 qubits)").steps)).toBe("All three qubits are now entangled.");
    expect(after(3, ...preset("GHZ (3 qubits)").steps, { gate: "CNOT", control: 1, target: 2 })).toBe("Only two qubits are still entangled.");
    expect(explain({ gate: "RX", q: 1, degrees: 90 })).toBe("RX on q1: turns the arrow 90° around the green x line.");
  });
});

describe("building and playing", () => {
  const add = (c: Circuit, ...steps: Step[]) => steps.reduce((x, step) => circuit(x, { do: "add", step }), c);

  it("plays an added gate, then stops on it with its path showing", () => {
    const c = add(EMPTY, one("H"));
    expect(c).toMatchObject({ pos: 0, goal: 1 });
    const mid = circuit(c, { do: "frame", ms: 400 });
    expect(sceneOf(mid).arrows[0][2]).toBeLessThan(1);
    const end = played(mid);
    expect(end).toMatchObject({ pos: 1, goal: 1, played: true });
    expect(sceneOf(end).turning).toMatchObject({ q: 0 });
    near(sceneOf(end).arrows[0], [1, 0, 0]);
    // Jumped to, not played: no line or path.
    expect(sceneOf(circuit(end, { do: "jump", to: 1 })).turning).toBeUndefined();
  });

  it("replaces the later steps when a gate is added after stepping back", () => {
    const c = circuit(played(add(EMPTY, one("H"), one("Z"), one("H"))), { do: "jump", to: 1 });
    expect(add(c, one("X")).steps.map((s) => s.gate)).toEqual(["H", "X"]);
  });

  it("goes back, forward, undoes and clears, even in the middle of a turn", () => {
    const three = played(add(EMPTY, one("H"), one("Z"), one("H")));
    expect(circuit(three, { do: "back" }).pos).toBe(2);
    expect(played(circuit(circuit(three, { do: "back" }), { do: "forward" })).pos).toBe(3);
    const mid = circuit(add(three, one("X")), { do: "frame", ms: 100 });
    expect(circuit(mid, { do: "back" })).toMatchObject({ pos: 3, goal: 3, t: 0 });
    expect(circuit(mid, { do: "undo" })).toMatchObject({ pos: 3, goal: 3, t: 0 });
    expect(circuit(three, { do: "undo" })).toMatchObject({ pos: 2, steps: three.steps.slice(0, 2) });
    expect(circuit(EMPTY, { do: "undo" })).toEqual(EMPTY);
    expect(circuit(EMPTY, { do: "forward" })).toEqual(EMPTY);
    expect(circuit(EMPTY, { do: "play", luck: [] })).toEqual(EMPTY);
    expect(circuit({ ...mid, n: 2 }, { do: "clear" })).toMatchObject({ n: 2, steps: [], pos: 0, goal: 0, t: 0 });
  });

  it("plays again from the start once it has ended", () => {
    const end = played(circuit(EMPTY, { do: "preset", preset: preset("Bell state") }));
    expect(end).toMatchObject({ n: 2, pos: 2 });
    expect(circuit(end, { do: "play", luck: [] })).toMatchObject({ pos: 0, goal: 2 });
  });

  it("starts afresh on another number of qubits, and leaves the circuit when it's the same", () => {
    const mid = circuit(add(EMPTY, one("H")), { do: "frame", ms: 100 });
    expect(circuit(mid, { do: "qubits", n: 3 })).toMatchObject({ n: 3, steps: [], pos: 0, goal: 0, t: 0 });
    expect(circuit(mid, { do: "qubits", n: 1 })).toBe(mid);
  });

  it("goes straight to the end for people who ask for less motion", () => {
    expect(circuit(circuit(EMPTY, { do: "preset", preset: preset("GHZ (3 qubits)") }), { do: "finish" })).toMatchObject({ pos: 3, goal: 3 });
  });

  it("stops adding at the limit, and says so", () => {
    const full = played(add(EMPTY, ...Array.from({ length: MAX_STEPS }, () => one("T"))));
    expect(add(full, one("X")).steps).toBe(full.steps);
    expect(sceneOf(add(full, one("X"))).says).toContain(`A circuit holds ${MAX_STEPS} steps.`);
  });
});

describe("removing a gate", () => {
  const remove = (c: Circuit, at: number) => circuit(c, { do: "remove", at });
  const load = (n: QubitCount, ...steps: Step[]) => played(circuit(EMPTY, { do: "preset", preset: { name: "", n, steps } }));
  const mixed: Step[] = [one("H"), { gate: "RY", q: 1, degrees: 75 }, { gate: "CNOT", control: 0, target: 2 }, { gate: "T", q: 2 }, { gate: "SWAP", control: 0, target: 1 }, { gate: "CZ", control: 2, target: 1 }, { gate: "MEASURE", q: 1, luck: 0.4 }, { gate: "DIVIDER" }, { gate: "H", q: 2 }, { gate: "MEASURE", q: 2, luck: 0.8 }];
  /** The page after a removal shows exactly what the circuit that's left gives, built from nothing. */
  const right = (c: Circuit, left: Step[]) => {
    expect(c.steps).toEqual(left);
    expect(c).toMatchObject({ pos: left.length, goal: left.length, t: 0 });
    const [shown, fresh] = [sceneOf(c), stateAfter(c.n, left)];
    near(shown.state.re, fresh.re);
    near(shown.state.im, fresh.im);
    shown.arrows.forEach((v, q) => near(v, arrow(fresh, q)));
    expect(shown.turning).toBeUndefined();
    expect(shown.says).toMatch(/^Removed /);
  };

  it("is right for every gate of a mixed circuit, standing at every step of it", () => {
    const c = load(3, ...mixed);
    for (let at = 0; at < mixed.length; at++) for (let pos = 0; pos <= mixed.length; pos++) right(remove(circuit(c, { do: "jump", to: pos }), at), mixed.filter((_, i) => i !== at));
  });

  it("is right in the middle of any turn: the one removed, one before it or one after", () => {
    for (let at = 0; at < mixed.length; at++) {
      let c = circuit(load(3, ...mixed), { do: "play", luck: [] });
      for (let i = 0; i < 1000 && c.pos < c.goal; i++) {
        if (i % 25 === 7) right(remove(c, at), mixed.filter((_, k) => k !== at));
        c = circuit(c, { do: "frame", ms: 16 });
      }
    }
  });

  it("says which gate went, and what the circuit that's left does", () => {
    const bell = load(2, ...preset("Bell state").steps);
    expect(sceneOf(remove(bell, 1)).says).toBe(`Removed CNOT on q0 and q1. Step 1. ${explain(one("H"))} This made a superposition of 2 possible results.`);
    expect(readState(sceneOf(remove(bell, 1)).state).entangled).toBe(0);
    // Without its H, the CNOT's control is never 1.
    expect(readState(sceneOf(remove(bell, 0)).state).results).toEqual(["|00⟩"]);
  });

  it("leaves an empty circuit after the only gate, and nothing to remove from it", () => {
    const none = remove(load(1, one("X")), 0);
    right(none, []);
    expect(readState(sceneOf(none).state).results).toEqual(["|0⟩"]);
    expect(remove(none, 0)).toBe(none);
    expect(remove(none, -1)).toBe(none);
  });

  it("is taken back by Undo, the gate in its old place, and so is every other change", () => {
    const c = load(3, ...mixed);
    const undo = (x: Circuit) => circuit(x, { do: "undo" });
    for (let at = 0; at < mixed.length; at++) expect(undo(remove(c, at))).toMatchObject({ n: 3, steps: mixed, pos: mixed.length, goal: mixed.length });
    expect(undo(undo(remove(remove(c, 5), 0))).steps).toEqual(mixed);
    expect(undo(circuit(c, { do: "clear" })).steps).toEqual(mixed);
    expect(undo(circuit(c, { do: "reset" }))).toMatchObject({ n: 3, steps: mixed });
    expect(undo(circuit(c, { do: "qubits", n: 1 }))).toMatchObject({ n: 3, steps: mixed });
    expect(undo(circuit(c, { do: "preset", preset: preset("H twice") }))).toMatchObject({ n: 3, steps: mixed });
    // A gate added after stepping back replaced the later ones: they come back too.
    expect(undo(circuit(circuit(c, { do: "jump", to: 2 }), { do: "add", step: one("X") })).steps).toEqual(mixed);
  });

  it("builds and plays on from what is left", () => {
    const c = remove(load(1, one("H"), one("Z"), one("H")), 1);
    const more = played(circuit(c, { do: "add", step: one("X") }));
    expect(more.steps.map((s) => s.gate)).toEqual(["H", "H", "X"]);
    near(sceneOf(more).arrows[0], [0, 0, -1]);
    expect(sceneOf(more).says).toMatch(/^Step 3/);
  });
});

/** Repeatable luck (mulberry32), so a run of thousands gives the same counts every time. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

describe("measuring", () => {
  const m = (q: number, luck = 0.5): Step => ({ gate: "MEASURE", q, luck });
  const load = (n: QubitCount, ...steps: Step[]) => played(circuit(EMPTY, { do: "preset", preset: { name: "", n, steps } }));
  const got = (c: Circuit) => [...sceneOf(c).results.values()].join("");
  const RUNS = 20_000;
  /** How often each set of results comes up when the circuit is played from the start, over and over. */
  const tally = (n: QubitCount, ...steps: Step[]) => {
    const roll = dice(7);
    const counts: Record<string, number> = {};
    let c = load(n, ...steps);
    for (let i = 0; i < RUNS; i++) {
      c = circuit(circuit(c, { do: "play", luck: steps.map(roll) }), { do: "finish" });
      counts[got(c)] = (counts[got(c)] ?? 0) + 1 / RUNS;
    }
    return counts;
  };

  it("comes out by the odds over many runs", () => {
    const quarter = tally(1, { gate: "RY", q: 0, degrees: 60 }, m(0));
    expect(quarter["1"]).toBeCloseTo(0.25, 1);
    expect(Math.abs(quarter["1"] - 0.25)).toBeLessThan(0.015);
    const two = tally(2, one("H"), { gate: "H", q: 1 }, m(0), m(1));
    for (const r of ["00", "01", "10", "11"]) expect(Math.abs(two[r] - 0.25)).toBeLessThan(0.015);
  });

  it("a Bell pair always agrees, half the time on each, whichever is measured first", () => {
    for (const order of [[m(0), m(1)], [m(1), m(0)]]) {
      const counts = tally(2, ...preset("Bell state").steps, ...order);
      expect(Object.keys(counts).sort()).toEqual(["00", "11"]);
      expect(Math.abs(counts["00"] - 0.5)).toBeLessThan(0.015);
    }
    expect(Object.keys(tally(2, ...preset("Bell |Ψ+⟩").steps, m(0), m(1))).sort()).toEqual(["01", "10"]);
    expect(Object.keys(tally(3, ...preset("GHZ (3 qubits)").steps, m(1), m(0), m(2))).sort()).toEqual(["000", "111"]);
  });

  it("measuring the same qubit twice in a row gives the same result", () => {
    expect(Object.keys(tally(1, one("H"), m(0), m(0))).sort()).toEqual(["00", "11"]);
  });

  it("leaves one qubit's result definite, the partner settled, and the odds adding up to 100%", () => {
    const steps: Step[] = [{ gate: "RY", q: 0, degrees: 75 }, { gate: "RX", q: 1, degrees: 45 }, { gate: "CNOT", control: 0, target: 2 }, { gate: "CZ", control: 1, target: 2 }];
    const before = stateAfter(3, steps);
    for (const q of [0, 1, 2]) for (const luck of [0, 0.999999]) {
      const measured = m(q, luck);
      const after = applyStep(before, measured);
      expect(oddsOf(after).reduce((sum, o) => sum + o.chance, 0)).toBeCloseTo(1, 12);
      near([arrow(after, q)[2]], [resultOf(before, measured as never) ? -1 : 1]);
      expect(lengthOf(arrow(after, q))).toBeCloseTo(1, 10);
    }
    const bell = load(2, ...preset("Bell state").steps, m(0, 0));
    expect(sceneOf(bell).says).toBe("Step 3. Measuring q0: the result is 0 or 1, by the odds, and the qubit stays there. q0 came out 1. That settled its partner too: q1 is 1.");
    expect(readState(sceneOf(bell).state)).toEqual({ results: ["|11⟩"], entangled: 0 });
  });

  it("never gives a result that has no chance, whatever the luck", () => {
    for (const luck of [0, 0.5, 0.9999999]) {
      expect(got(load(1, m(0, luck)))).toBe("0");
      expect(got(load(1, one("X"), m(0, luck)))).toBe("1");
      expect(got(load(1, one("H"), one("H"), m(0, luck)))).toBe("0");
    }
    expect(sceneOf(load(1, one("X"), m(0))).says).toMatch(/q0 is 1: the only result it could give\.$/);
  });

  it("keeps its result when stepped back and forth over, and gives new ones only when played from the start or measured again", () => {
    const roll = dice(3);
    const steps: Step[] = [one("H"), m(0, 0.2), one("H"), m(0, 0.7)];
    let c = load(1, ...steps);
    const first = got(c);
    for (let i = 0; i < 20; i++) {
      c = circuit(c, { do: "back" });
      c = circuit(c, { do: "back" });
      c = played(circuit(c, { do: "forward" }));
      c = played(circuit(c, { do: "forward" }));
      expect(got(c)).toBe(first);
    }
    // Playing on from the middle finishes the same run.
    expect(got(played(circuit(circuit(c, { do: "jump", to: 2 }), { do: "play", luck: [0.9, 0.9, 0.9, 0.1] })))).toBe(first);
    const seen = new Set(Array.from({ length: 60 }, () => got((c = played(circuit(c, { do: "play", luck: steps.map(roll) }))))));
    expect([...seen].sort()).toEqual(["00", "01", "10", "11"]);
  });

  it("shows a result only once it's measured", () => {
    const c = load(1, one("H"), m(0));
    expect(sceneOf(c).results.has(1)).toBe(true);
    expect(sceneOf(circuit(c, { do: "back" })).results.size).toBe(0);
    const mid = circuit(circuit(circuit(c, { do: "back" }), { do: "forward" }), { do: "frame", ms: 100 });
    expect(sceneOf(mid).results.size).toBe(0);
    expect(readState(sceneOf(mid).state).results).toHaveLength(2);
  });

  it("measures again where it stands, counting what came up, with the partner still agreeing", () => {
    const roll = dice(11);
    let c = circuit(load(2, ...preset("Bell state").steps, m(0), m(1)), { do: "jump", to: 3 });
    for (let i = 0; i < 400; i++) {
      c = circuit(c, { do: "measure", luck: roll() });
      const end = got(circuit(c, { do: "jump", to: 4 }));
      expect(end[0]).toBe(end[1]);
    }
    expect(c.pos).toBe(3);
    expect(c.tally![0] + c.tally![1]).toBe(401);
    expect(Math.abs(c.tally![0] / 401 - 0.5)).toBeLessThan(0.08);
    expect(sceneOf(c).says).toContain(`Measured 401 times: 0 came up ${c.tally![0]}, and 1 came up ${c.tally![1]}. This time q0 came out `);
    expect(circuit(c, { do: "back" }).tally).toBeUndefined();
    // Nothing to measure again on a gate.
    const gate = circuit(c, { do: "jump", to: 1 });
    expect(circuit(gate, { do: "measure", luck: 0 })).toBe(gate);
  });

  it("follows the new odds when a gate before it goes, and gates after it start from its result", () => {
    const c = load(1, one("X"), m(0), one("H"));
    expect(got(c)).toBe("1");
    const without = circuit(c, { do: "remove", at: 0 });
    expect(got(without)).toBe("0");
    near(sceneOf(without).arrows[0], [1, 0, 0]);
    near(sceneOf(c).arrows[0], [-1, 0, 0]);
    // Taking the measurement out brings the interference back.
    expect(readState(sceneOf(circuit(load(1, one("H"), m(0), one("H")), { do: "remove", at: 1 })).state).results).toEqual(["|0⟩"]);
    const undone = circuit(without, { do: "undo" });
    expect(got(undone)).toBe("1");
  });
});

describe("dividers", () => {
  const divider: Step = { gate: "DIVIDER" };
  const load = (n: QubitCount, ...steps: Step[]) => played(circuit(EMPTY, { do: "preset", preset: { name: "", n, steps } }));
  it("change nothing, wherever they are", () => {
    const steps = preset("GHZ (3 qubits)").steps;
    for (let at = 0; at <= steps.length; at++) {
      const c = load(3, ...steps.slice(0, at), divider, ...steps.slice(at));
      expect(sceneOf(c).state).toEqual(stateAfter(3, steps));
      expect(circuit(c, { do: "remove", at }).steps).toEqual(steps);
    }
  });
  it("say what they are", () => {
    expect(sceneOf(load(1, one("H"), divider)).says).toBe("Step 2. Divider: marks off a stage of the circuit. It changes nothing.");
  });
});
