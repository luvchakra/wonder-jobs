/**
 * The Bloch sphere playground's circuit (Skill Up → Quantum Gates and Entanglement → Hands on): up to three qubits, the
 * gates as turns of each qubit's arrow, and what the state says. Pure maths, no drawing. Labels read right to left, as
 * in Qiskit and the course: in |10⟩, q0 is 0 and q1 is 1.
 */

export type Vec = readonly [x: number, y: number, z: number];
export type FixedGate = "X" | "Y" | "Z" | "H" | "S" | "T";
export type TurnGate = "RX" | "RY" | "RZ";
export type PairGate = "CNOT" | "CZ" | "SWAP";
export type Step = { gate: FixedGate; q: number } | { gate: TurnGate; q: number; degrees: number } | { gate: PairGate; control: number; target: number } | Measure | { gate: "DIVIDER" };
/**
 * A measurement. Its luck, a number from 0 up to 1, is drawn when it's added and kept with it, and the result follows
 * from the luck and the odds at that point: stepping back and forth can't change it, and once the gates before it change
 * it is right for the new odds.
 */
export type Measure = { gate: "MEASURE"; q: number; luck: number };
export type QubitCount = 1 | 2 | 3;

export const FIXED_GATES: readonly FixedGate[] = ["X", "Y", "Z", "H", "S", "T"];
export const TURN_GATES: readonly TurnGate[] = ["RX", "RY", "RZ"];
export const PAIR_GATES: readonly PairGate[] = ["CNOT", "CZ", "SWAP"];

/** Amplitudes by basis state; bit k of the index is qubit k. */
export interface State {
  re: number[];
  im: number[];
}
interface Complex {
  re: number;
  im: number;
}
type Matrix = readonly [readonly [Complex, Complex], readonly [Complex, Complex]];

const PI = Math.PI;
/** A result this unlikely is only rounding in the arithmetic. */
const NONE = 1e-9;
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], h: [Math.SQRT1_2, 0, Math.SQRT1_2] } as const satisfies Record<string, Vec>;
const FIXED: Record<FixedGate, { axis: keyof typeof AXES; turn: number; says: string }> = {
  X: { axis: "x", turn: PI, says: "half a turn around the green x line. Top and bottom swap, so |0⟩ becomes |1⟩." },
  Y: { axis: "y", turn: PI, says: "half a turn around the purple y line. Top and bottom swap, like X, but the equator lands differently." },
  Z: { axis: "z", turn: PI, says: "half a turn around the blue up-down line. The height stays, so the odds stay. |+⟩ becomes |−⟩." },
  H: { axis: "h", turn: PI, says: "half a turn around the slanted line between x and up. The top swaps with |+⟩, the bottom with |−⟩." },
  S: { axis: "z", turn: PI / 2, says: "a quarter turn around the blue up-down line. |+⟩ becomes |+i⟩. Two S make one Z." },
  T: { axis: "z", turn: PI / 4, says: "an eighth of a turn around the blue up-down line. Two T make one S." },
};
const TURN_AXIS: Record<TurnGate, "x" | "y" | "z"> = { RX: "x", RY: "y", RZ: "z" };
const LINE = { x: "green x", y: "purple y", z: "blue up-down" };

const isMeasure = (s: Step): s is Measure => s.gate === "MEASURE";
const isPair = (s: Step): s is Extract<Step, { gate: PairGate }> => "control" in s;

/** The gate's matrix after a share `t` of its turn. A fixed gate carries the phase that makes it the textbook matrix at 1. */
function matrix(axis: Vec, turn: number, phase: number, t: number): Matrix {
  const c = Math.cos((turn * t) / 2);
  const s = Math.sin((turn * t) / 2);
  const [x, y, z] = axis;
  const p = { re: Math.cos(phase * t), im: Math.sin(phase * t) };
  const by = (re: number, im: number): Complex => ({ re: re * p.re - im * p.im, im: re * p.im + im * p.re });
  return [
    [by(c, -s * z), by(-s * y, -s * x)],
    [by(s * y, -s * x), by(c, s * z)],
  ];
}

/** Which qubit a step turns, around what, and how far. Nothing for a SWAP, a measurement or a divider: they don't turn. */
function turnOf(step: Step): { q: number; control?: number; axis: Vec; turn: number; phase: number } | null {
  if (step.gate === "SWAP" || step.gate === "DIVIDER" || isMeasure(step)) return null;
  if (isPair(step)) return { q: step.target, control: step.control, axis: step.gate === "CNOT" ? AXES.x : AXES.z, turn: PI, phase: PI / 2 };
  if ("degrees" in step) return { q: step.q, axis: AXES[TURN_AXIS[step.gate]], turn: (step.degrees * PI) / 180, phase: 0 };
  const g = FIXED[step.gate];
  return { q: step.q, axis: AXES[g.axis], turn: g.turn, phase: g.turn / 2 };
}

export function startState(n: number): State {
  const size = 1 << n;
  return { re: Array.from({ length: size }, (_, i) => (i ? 0 : 1)), im: new Array<number>(size).fill(0) };
}

const chanceOfOne = (state: State, q: number) => state.re.reduce((sum, re, i) => sum + (i & (1 << q) ? re * re + state.im[i] * state.im[i] : 0), 0);

/** What a measurement gives on this state: by the odds, and never a result that has no chance. */
export function resultOf(state: State, m: Measure): 0 | 1 {
  const p = chanceOfOne(state, m.q);
  if (p < NONE) return 0;
  if (p > 1 - NONE) return 1;
  return m.luck < p ? 1 : 0;
}

/** The state left by a result: the parts that disagree with it are gone, and the rest add up to 100% again. */
function collapse(state: State, q: number, result: 0 | 1): State {
  const keep = (i: number) => ((i >> q) & 1) === result;
  const size = Math.sqrt(state.re.reduce((sum, re, i) => sum + (keep(i) ? re * re + state.im[i] * state.im[i] : 0), 0));
  const cut = (xs: number[]) => xs.map((x, i) => (keep(i) ? x / size : 0));
  return { re: cut(state.re), im: cut(state.im) };
}

/** The state after a share `t` (0 to 1) of a step. A SWAP or a measurement happens at once, at the end. */
export function applyStep(state: State, step: Step, t = 1): State {
  if (isMeasure(step)) return t < 1 ? state : collapse(state, step.q, resultOf(state, step));
  const re = [...state.re];
  const im = [...state.im];
  const turn = turnOf(step);
  if (!turn) {
    if (t < 1 || !isPair(step)) return { re, im };
    const [a, b] = [1 << step.control, 1 << step.target];
    for (let i = 0; i < re.length; i++) {
      if (!(i & a) || i & b) continue;
      const j = i ^ a ^ b;
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
    return { re, im };
  }
  const [[a, b], [c, d]] = matrix(turn.axis, turn.turn, turn.phase, t);
  const bit = 1 << turn.q;
  for (let i = 0; i < re.length; i++) {
    if (i & bit || (turn.control !== undefined && !(i & (1 << turn.control)))) continue;
    const j = i | bit;
    const [r0, i0, r1, i1] = [re[i], im[i], re[j], im[j]];
    re[i] = a.re * r0 - a.im * i0 + b.re * r1 - b.im * i1;
    im[i] = a.re * i0 + a.im * r0 + b.re * i1 + b.im * r1;
    re[j] = c.re * r0 - c.im * i0 + d.re * r1 - d.im * i1;
    im[j] = c.re * i0 + c.im * r0 + d.re * i1 + d.im * r1;
  }
  return { re, im };
}

export const stateAfter = (n: number, steps: readonly Step[]): State => steps.reduce((s, step) => applyStep(s, step), startState(n));

/** One qubit's arrow. Shorter than 1 when the qubit is entangled with another. */
export function arrow(state: State, q: number): Vec {
  let [x, y, z] = [0, 0, 0];
  const bit = 1 << q;
  for (let i = 0; i < state.re.length; i++) {
    if (i & bit) continue;
    const j = i | bit;
    const [r0, i0, r1, i1] = [state.re[i], state.im[i], state.re[j], state.im[j]];
    x += 2 * (r0 * r1 + i0 * i1);
    y += 2 * (r0 * i1 - i0 * r1);
    z += r0 * r0 + i0 * i0 - r1 * r1 - i1 * i1;
  }
  return [x, y, z];
}

export const lengthOf = (v: Vec) => Math.hypot(...v);
const NEARLY = 1e-6;

export type Kind = "definite" | "superposition" | "entangled";

/** What one qubit's arrow says, in words. */
export function readArrow(v: Vec): { kind: Kind; says: string; one: number; length: number } {
  const length = Math.min(1, lengthOf(v));
  const p = Math.min(1, Math.max(0, (1 - v[2]) / 2));
  const one = Math.round(p * 100);
  if (length < 0.005) return { kind: "entangled", says: "Entangled fully", one, length: 0 };
  // Never shown as 1.00 while it's shorter than 1.
  if (length < 1 - NEARLY) return { kind: "entangled", says: "Entangled partly", one, length: Math.min(0.99, length) };
  if (p < NONE) return { kind: "definite", says: "Definite: always 0", one, length: 1 };
  if (p > 1 - NONE) return { kind: "definite", says: "Definite: always 1", one, length: 1 };
  return { kind: "superposition", says: "Superposition", one, length: 1 };
}

/** The six named points on the ball. */
export const POINTS: readonly { at: Vec; name: string }[] = [
  { at: [0, 0, 1], name: "|0⟩" },
  { at: [0, 0, -1], name: "|1⟩" },
  { at: [1, 0, 0], name: "|+⟩" },
  { at: [-1, 0, 0], name: "|−⟩" },
  { at: [0, 1, 0], name: "|+i⟩" },
  { at: [0, -1, 0], name: "|−i⟩" },
];
/** The named point the arrow is on, or "in between"; nothing while it's entangled. */
export function placeOf(v: Vec): string {
  if (lengthOf(v) < 1 - NEARLY) return "";
  return POINTS.find(({ at }) => Math.hypot(at[0] - v[0], at[1] - v[1], at[2] - v[2]) < 1e-3)?.name ?? "in between";
}

const minus = (s: string) => s.replace(/-/g, "−");
export function amplitude(re: number, im: number): string {
  const tidy = (x: number) => (Math.abs(x) < 5e-4 ? 0 : Math.round(x * 1000) / 1000);
  const [r, i] = [tidy(re), tidy(im)];
  if (!i) return minus(String(r));
  if (!r) return minus(`${i}i`);
  return minus(`${r} ${i < 0 ? "-" : "+"} ${Math.abs(i)}i`);
}

export interface Odds {
  label: string;
  chance: number;
  amplitude: string;
}
export function oddsOf(state: State): Odds[] {
  const n = Math.log2(state.re.length);
  return state.re.map((re, i) => ({ label: `|${i.toString(2).padStart(n, "0")}⟩`, chance: re * re + state.im[i] * state.im[i], amplitude: amplitude(re, state.im[i]) }));
}

/** The whole state: the results that are possible, and how many of its qubits are entangled. */
export function readState(state: State): { results: string[]; entangled: number } {
  const n = Math.log2(state.re.length);
  return {
    results: oddsOf(state).filter((o) => o.chance > NONE).map((o) => o.label),
    entangled: Array.from({ length: n }, (_, q) => arrow(state, q)).filter((v) => lengthOf(v) < 1 - NEARLY).length,
  };
}

export function stepName(s: Step): string {
  if (s.gate === "DIVIDER") return "divider";
  if (isMeasure(s)) return `measurement of q${s.q}`;
  return isPair(s) ? `${s.gate} on q${s.control} and q${s.target}` : `${s.gate}${"degrees" in s ? ` ${s.degrees}°` : ""} on q${s.q}`;
}

export function explain(s: Step): string {
  if (s.gate === "DIVIDER") return "Divider: marks off a stage of the circuit. It changes nothing.";
  if (isMeasure(s)) return `Measuring q${s.q}: the result is 0 or 1, by the odds, and the qubit stays there.`;
  if (isPair(s)) {
    if (s.gate === "CNOT") return `CNOT, control q${s.control}, target q${s.target}: wherever q${s.control} is 1, q${s.target} gets an X.`;
    if (s.gate === "CZ") return `CZ on q${s.control} and q${s.target}: flips the sign of the part where both are 1. Like Z, it doesn't show in the odds until an H follows.`;
    return `SWAP: q${s.control} and q${s.target} trade places.`;
  }
  if ("degrees" in s) return `${s.gate} on q${s.q}: turns the arrow ${s.degrees}° around the ${LINE[TURN_AXIS[s.gate]]} line.`;
  return `${s.gate} on q${s.q}: ${FIXED[s.gate].says}`;
}

/** What a measurement gave, and what it settled for the qubits entangled with the one measured. */
function effectOfMeasure(before: State, after: State, m: Measure): string {
  const result = resultOf(before, m);
  const p = chanceOfOne(before, m.q);
  if (p < NONE || p > 1 - NONE) return `q${m.q} is ${result}: the only result it could give.`;
  const linked = Array.from({ length: Math.log2(before.re.length) }, (_, q) => q).filter((q) => q !== m.q && lengthOf(arrow(before, q)) < 1 - NEARLY);
  const settled = linked.map((q) => ({ q, now: readArrow(arrow(after, q)) })).filter(({ now }) => now.kind === "definite");
  const also = settled.map(({ q, now }) => `q${q} is ${now.one ? 1 : 0}`).join(" and ");
  return `q${m.q} came out ${result}.${also ? ` That settled its partner${settled.length > 1 ? "s" : ""} too: ${also}.` : lengthOf(arrow(before, m.q)) < 1 - NEARLY ? ` q${m.q} is no longer entangled.` : ""}`;
}

/** What a step did to the results: superposition, entanglement, the odds. */
export function effectOf(before: State, after: State, step?: Step): string {
  if (step?.gate === "DIVIDER") return "";
  if (step && isMeasure(step)) return effectOfMeasure(before, after, step);
  const [a, b] = [readState(before), readState(after)];
  const said: string[] = [];
  if (b.entangled > a.entangled) said.push(`${b.entangled === 3 ? "All three" : "Two"} qubits are now entangled.`);
  else if (b.entangled < a.entangled) said.push(b.entangled ? "Only two qubits are still entangled." : "The qubits are no longer entangled.");
  if (a.results.length === 1 && b.results.length > 1) said.push(`This made a superposition of ${b.results.length} possible results.`);
  else if (a.results.length > 1 && b.results.length === 1) said.push(`The parts interfered, and only ${b.results[0]} is left.`);
  else if (a.results.length !== b.results.length) said.push(`Possible results went from ${a.results.length} to ${b.results.length}.`);
  if (said.length) return said.join(" ");
  const [p, q] = [oddsOf(before), oddsOf(after)];
  return p.every((o, i) => Math.abs(o.chance - q[i].chance) < NEARLY) ? "The odds did not change." : "The odds changed.";
}

export interface Preset {
  name: string;
  n: QubitCount;
  steps: readonly Step[];
}
const h = (q: number): Step => ({ gate: "H", q });
const cnot = (control: number, target: number): Step => ({ gate: "CNOT", control, target });
export const PRESETS: readonly Preset[] = [
  { name: "H twice", n: 1, steps: [h(0), h(0)] },
  { name: "H Z H", n: 1, steps: [h(0), { gate: "Z", q: 0 }, h(0)] },
  { name: "|+⟩ to |+i⟩", n: 1, steps: [h(0), { gate: "S", q: 0 }] },
  { name: "Bell state", n: 2, steps: [h(0), cnot(0, 1)] },
  { name: "Bell |Ψ+⟩", n: 2, steps: [h(0), { gate: "X", q: 1 }, cnot(0, 1)] },
  { name: "Not entangled", n: 2, steps: [h(0), h(1), cnot(0, 1)] },
  { name: "GHZ (3 qubits)", n: 3, steps: [h(0), cnot(0, 1), cnot(1, 2)] },
];

/** The circuit being built and played. While `pos` is behind `goal`, step `pos` is turning and `t` is how far it has got. */
export interface Circuit {
  n: QubitCount;
  steps: readonly Step[];
  /** Steps done. */
  pos: number;
  /** Where playing stops. */
  goal: number;
  t: number;
  /** The last step was played, not jumped to: its line and path stay on the ball. */
  played: boolean;
  /** What the last press did, where the step's own words don't say it. */
  note?: string;
  /** How often the measurement the page is on has given 0 and 1, once it's been measured again. */
  tally?: readonly [zeros: number, ones: number];
  /** The circuits before each change, latest last: what Undo goes back to. */
  past: readonly { n: QubitCount; steps: readonly Step[] }[];
}
export type Action =
  | { do: "add"; step: Step }
  | { do: "jump"; to: number }
  | { do: "back" }
  | { do: "forward" }
  /** Playing from the start is a new run: each measurement gets new luck from `luck`, by its place in the circuit. */
  | { do: "play"; luck: readonly number[] }
  /** Measures again where the page is, on a measurement. */
  | { do: "measure"; luck: number }
  /** Takes out one gate, wherever it is, and stands at the end of the circuit that's left. */
  | { do: "remove"; at: number }
  /** Puts back the circuit as it was before the last change, whatever that was. */
  | { do: "undo" }
  | { do: "clear" }
  /** One qubit and an empty circuit. */
  | { do: "reset" }
  | { do: "qubits"; n: QubitCount }
  | { do: "preset"; preset: Preset }
  /** Time passing, in milliseconds. */
  | { do: "frame"; ms: number }
  /** Straight to the end of what is playing: for people who ask for less motion. */
  | { do: "finish" };

export const EMPTY: Circuit = { n: 1, steps: [], pos: 0, goal: 0, t: 0, played: false, past: [] };
const TURN_MS = 850;
/** A divider is passed almost at once. */
const DIVIDER_MS = 200;
/** A breath between two steps played one after the other, as a share of a turn. */
const PAUSE = 0.4;
/** Enough for any lesson; the strip scrolls sideways. */
export const MAX_STEPS = 40;

const MAX_UNDO = 50;

const still = (c: Circuit, pos: number, note?: string): Circuit => {
  const at = Math.max(0, Math.min(pos, c.steps.length));
  return { ...c, pos: at, goal: at, t: 0, played: false, note, tally: undefined };
};
/** The circuit changed to another, at rest at its end, with the one before it kept for Undo. */
const change = (c: Circuit, n: QubitCount, steps: readonly Step[], note?: string): Circuit =>
  still({ ...c, n, steps, past: [...c.past, { n: c.n, steps: c.steps }].slice(-MAX_UNDO) }, steps.length, note);
/** The step the page is on: the one turning, or the last one done; -1 at the start. */
export const currentStep = (c: Circuit) => (c.pos < c.goal ? c.pos : c.pos - 1);

export function circuit(c: Circuit, a: Action): Circuit {
  const playing = c.pos < c.goal;
  switch (a.do) {
    case "add": {
      // After stepping back, a new gate replaces the steps that came next.
      const kept = c.steps.slice(0, c.goal);
      if (kept.length >= MAX_STEPS) return { ...c, note: `A circuit holds ${MAX_STEPS} steps. Remove one to add another.` };
      const next = change(c, c.n, [...kept, a.step]);
      // The gates before it that are still playing play on.
      return { ...next, pos: c.pos, t: c.t, played: c.played };
    }
    case "remove": {
      const gone = c.steps[a.at];
      if (!gone) return c;
      return change(c, c.n, c.steps.filter((_, i) => i !== a.at), `Removed ${stepName(gone)}.`);
    }
    case "jump":
      return still(c, a.to);
    case "back":
      return still(c, playing ? c.pos : c.pos - 1);
    case "forward":
      return playing || c.pos >= c.steps.length ? c : { ...c, goal: c.pos + 1, t: 0, note: undefined, tally: undefined };
    case "play": {
      if (!c.steps.length) return c;
      const again = !playing && (c.pos === 0 || c.pos >= c.steps.length);
      const run = again ? { ...still(c, 0), steps: c.steps.map((s, i) => (isMeasure(s) ? { ...s, luck: a.luck[i] ?? s.luck } : s)) } : c;
      return { ...run, goal: run.steps.length, note: undefined, tally: undefined };
    }
    case "measure": {
      const m = c.steps[c.pos - 1];
      if (playing || !m || !isMeasure(m)) return c;
      const before = stateAfter(c.n, c.steps.slice(0, c.pos - 1));
      const next = { ...m, luck: a.luck };
      const count = [...(c.tally ?? (resultOf(before, m) ? [0, 1] : [1, 0]))] as [number, number];
      count[resultOf(before, next)]++;
      const note = `Measured ${count[0] + count[1]} times: 0 came up ${count[0]}, and 1 came up ${count[1]}.`;
      return { ...still(c, c.pos, note), steps: c.steps.map((s, i) => (i === c.pos - 1 ? next : s)), tally: count };
    }
    case "undo": {
      const last = c.past.at(-1);
      return last ? still({ ...c, ...last, past: c.past.slice(0, -1) }, last.steps.length, "Undone.") : c;
    }
    case "clear":
      return c.steps.length ? change(c, c.n, []) : c;
    case "reset":
      return c.steps.length || c.n > 1 ? change(c, 1, []) : c;
    case "qubits":
      return a.n === c.n ? c : change(c, a.n, []);
    case "preset":
      return { ...change(c, a.preset.n, a.preset.steps), pos: 0 };
    case "frame": {
      if (!playing) return c;
      const t = c.t + a.ms / (c.steps[c.pos].gate === "DIVIDER" ? DIVIDER_MS : TURN_MS);
      const more = c.pos + 1 < c.goal;
      return t >= (more ? 1 + PAUSE : 1) ? { ...c, pos: c.pos + 1, t: 0, played: true } : { ...c, t };
    }
    case "finish":
      return playing ? { ...c, pos: c.goal, t: 0, played: true } : c;
  }
}

/** Points along the path the step's arrow takes, for the dotted trail. */
const TRAIL = 40;

/** Everything the page shows for a circuit at this moment. */
export function sceneOf(c: Circuit): { /** The result of each measurement done so far, by its place in the circuit. */ results: ReadonlyMap<number, 0 | 1>; state: State; arrows: Vec[]; turning?: { q: number; axis: Vec; trail: Vec[] }; says: string } {
  const playing = c.pos < c.goal;
  const t = Math.min(1, c.t);
  const shownStep = currentStep(c);
  const step = c.steps[shownStep];
  const before = stateAfter(c.n, c.steps.slice(0, Math.max(0, shownStep)));
  const state = step ? applyStep(before, step, playing ? t : 1) : before;
  const turn = step && (playing || c.played) ? turnOf(step) : null;
  const results = new Map<number, 0 | 1>();
  c.steps.slice(0, c.pos).reduce((s, x, i) => {
    if (isMeasure(x)) results.set(i, resultOf(s, x));
    return applyStep(s, x);
  }, startState(c.n));
  return {
    results,
    state,
    arrows: Array.from({ length: c.n }, (_, q) => arrow(state, q)),
    turning: turn && step ? { q: turn.q, axis: turn.axis, trail: Array.from({ length: Math.floor((playing ? t : 1) * TRAIL) + 1 }, (_, i) => arrow(applyStep(before, step, i / TRAIL), turn.q)) } : undefined,
    says: `${c.note ? `${c.note} ` : ""}${step ? `${c.tally ? "This time" : `Step ${shownStep + 1}. ${explain(step)}`}${playing ? "" : ` ${effectOf(before, state, step)}`}`.trimEnd() : `${c.n === 1 ? "The qubit starts" : `All ${c.n} qubits start`} at |0⟩, the arrow straight up. ${c.steps.length ? "Play the circuit, or go forward one step." : "Tap a gate below, or a circuit to try: it plays straight away."}`}`,
  };
}
