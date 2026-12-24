import { describe, expect, it } from "vitest";
import { EMPTY, MAX_STEPS, PRESETS, amplitude, applyStep, arrow, circuit, effectOf, explain, lengthOf, oddsOf, placeOf, readArrow, readState, sceneOf, startState, stateAfter, type Circuit, type FixedGate, type QubitCount, type Step } from "./bloch";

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
    expect(circuit(three, { do: "undo" })).toMatchObject({ pos: 2 });
    expect(circuit(EMPTY, { do: "undo" })).toEqual(EMPTY);
    expect(circuit(EMPTY, { do: "forward" })).toEqual(EMPTY);
    expect(circuit(EMPTY, { do: "play" })).toEqual(EMPTY);
    expect(circuit({ ...mid, n: 2 }, { do: "clear" })).toEqual({ ...EMPTY, n: 2 });
  });

  it("plays again from the start once it has ended", () => {
    const end = played(circuit(EMPTY, { do: "preset", preset: preset("Bell state") }));
    expect(end).toMatchObject({ n: 2, pos: 2 });
    expect(circuit(end, { do: "play" })).toMatchObject({ pos: 0, goal: 2 });
  });

  it("starts afresh on another number of qubits, and leaves the circuit when it's the same", () => {
    const mid = circuit(add(EMPTY, one("H")), { do: "frame", ms: 100 });
    expect(circuit(mid, { do: "qubits", n: 3 })).toEqual({ ...EMPTY, n: 3 });
    expect(circuit(mid, { do: "qubits", n: 1 })).toBe(mid);
  });

  it("goes straight to the end for people who ask for less motion", () => {
    expect(circuit(circuit(EMPTY, { do: "preset", preset: preset("GHZ (3 qubits)") }), { do: "finish" })).toMatchObject({ pos: 3, goal: 3 });
  });

  it("stops adding at the limit", () => {
    const full = played(add(EMPTY, ...Array.from({ length: MAX_STEPS }, () => one("T"))));
    expect(add(full, one("X"))).toBe(full);
  });
});
