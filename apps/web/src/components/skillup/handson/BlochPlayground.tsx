"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Gauge, Play, SkipBack, Trash2 } from "lucide-react";
import { circuit, currentStep, EMPTY, explain, FIXED_GATES, MAX_STEPS, oddsOf, PAIR_GATES, PRESETS, readState, sceneOf, stepName, TURN_GATES, type Circuit, type QubitCount, type State, type Step } from "@/domain/skills/bloch";
import { Button, IconButton } from "@/components/common/Button";
import { Chip, Segmented } from "@/components/common/Input";
import { Fold } from "@/components/common/Fold";
import { cn } from "@/lib/cn";
import { KIND, QubitBall } from "./QubitBall";

/** Under the app's top bar, and its module row where there is one; both slide away on a phone. On a desktop there is no bar. In full screen, under the section's own title row. Not on a phone on its side, where the balls would fill the screen. */
const PINNED = "sticky z-10 top-[calc(var(--wj-top-h,4rem)+var(--row,0px)-var(--wj-top-hidden,0px))] lg:top-0 [[data-module-row]_&]:[--row:3.25rem] [@media(max-height:520px)]:static group-data-full/full:!top-14";

/** Beside the circuit, the odds stay under the balls as the learner scrolls to the gates. */
const PINNED_ODDS = "@2xl:sticky @2xl:top-[calc(min(24vh,260px)+6.5rem)] [@media(max-height:700px)]:!static group-data-full/full:!static";

/** The luck of a run's measurements. Drawn here, in the press: the circuit's own code stays the same every time. */
const newLuck = () => Array.from({ length: MAX_STEPS }, () => Math.random());

/** Three qubits to turn, and a circuit to build and play (owner's Bloch sphere playground, 2026-12-24). */
export default function BlochPlayground() {
  const [c, act] = useReducer(circuit, EMPTY);
  const [turned, setTurned] = useState(0);
  const playing = c.pos < c.goal;
  useEffect(() => {
    if (!playing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      act({ do: "finish" });
      return;
    }
    let last = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      // A tab left and come back to carries on; it doesn't leap.
      act({ do: "frame", ms: Math.min(Math.max(now - last, 0), 100) });
      last = now;
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  const scene = sceneOf(c);
  return (
    <div className="mt-1 text-[14px] text-ink-2">
      <p className="text-ink-3">Each qubit is an arrow on a ball, and every gate turns it. Drag a ball to look around it.</p>
      <ul aria-label="Qubits" className={cn(PINNED, "-mx-1 mt-3 flex gap-2 bg-surface px-1 py-1.5")}>
        {scene.arrows.map((arrow, q) => (
          <QubitBall key={q} q={q} arrow={arrow} turning={scene.turning?.q === q ? scene.turning : undefined} turned={turned} crowded={c.n === 3} />
        ))}
      </ul>
      <p aria-live="polite" aria-atomic className="mt-2 min-h-[7.5rem] rounded-[12px] bg-bg-soft px-3 py-2.5 leading-snug text-ink sm:min-h-[4rem]">
        {scene.says}
      </p>
      <div className="@container mt-4">
        <div className="grid gap-x-6 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_240px]">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-ink">Circuit</h3>
            <Strip c={c} results={scene.results} onJump={(to) => act({ do: "jump", to })} onRemove={(at) => act({ do: "remove", at })} onMeasure={() => act({ do: "measure", luck: Math.random() })} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!c.steps.length} icon={<Play className="size-4" aria-hidden />} onClick={() => act({ do: "play", luck: newLuck() })}>
                Play all
              </Button>
              <IconButton size="lg" label="Back to the start" variant="outline" disabled={!c.pos && !playing} onClick={() => act({ do: "jump", to: 0 })} icon={<SkipBack className="size-4" aria-hidden />} />
              <IconButton size="lg" label="Back one step" variant="outline" disabled={!c.pos && !playing} onClick={() => act({ do: "back" })} icon={<ChevronLeft className="size-5" aria-hidden />} />
              <IconButton size="lg" label="Forward one step" variant="outline" disabled={playing || c.pos >= c.steps.length} onClick={() => act({ do: "forward" })} icon={<ChevronRight className="size-5" aria-hidden />} />
              <Button size="sm" variant="ghost" disabled={!c.past.length} onClick={() => act({ do: "undo" })}>
                Undo
              </Button>
              <Button size="sm" variant="ghost" disabled={!c.steps.length} onClick={() => act({ do: "clear" })}>
                Clear
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  act({ do: "reset" });
                  setTurned((n) => n + 1);
                }}
              >
                Reset all
              </Button>
            </div>
            <Gates key={turned} n={c.n} onQubits={(n) => act({ do: "qubits", n })} onAdd={(step) => act({ do: "add", step })} />
            <h3 className="mt-5 text-[15px] font-semibold text-ink">Circuits to try</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <Chip key={preset.name} onClick={() => act({ do: "preset", preset })}>
                  {preset.name}
                </Chip>
              ))}
            </div>
          </div>
          <Results state={scene.state} measured={c.steps.flatMap((s, i) => (s.gate === "MEASURE" && scene.results.has(i) ? [`q${s.q} = ${scene.results.get(i)}`] : []))} />
        </div>
      </div>
      <div className="mt-5 grid gap-2">
        <Fold title="How to read the balls">
          <Pairs items={READING} />
        </Fold>
        <Fold title="What each gate does">
          <Pairs items={TURNS} />
        </Fold>
      </div>
    </div>
  );
}

/** What can be added: how many qubits, which one, and the gates. */
function Gates({ n, onQubits, onAdd }: { n: QubitCount; onQubits: (n: QubitCount) => void; onAdd: (step: Step) => void }) {
  const [picked, setPicked] = useState(0);
  const [degrees, setDegrees] = useState(90);
  const [pair, setPair] = useState({ control: 0, target: 1 });
  // A circuit to try may have fewer qubits than the one picked before it.
  const q = Math.min(picked, n - 1);
  const control = Math.min(pair.control, n - 1);
  const target = pair.target < n && pair.target !== control ? pair.target : control === 0 ? 1 : 0;
  return (
    <>
      <h3 className="mt-5 text-[15px] font-semibold text-ink">Add gates</h3>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="flex items-center gap-2">
          <span aria-hidden>Qubits</span>
          <Segmented label="How many qubits" value={String(n)} onChange={(v) => onQubits(Number(v) as QubitCount)} options={["1", "2", "3"].map((v) => ({ value: v, label: v }))} />
        </span>
        {n > 1 && <OnQubit says="On" label="Which qubit the gate turns" n={n} value={q} onChange={setPicked} />}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
        {FIXED_GATES.map((gate) => (
          <Gate key={gate} name={gate} step={{ gate, q }} onAdd={onAdd} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
        {TURN_GATES.map((gate) => (
          <Gate key={gate} name={gate} step={{ gate, q, degrees }} onAdd={onAdd} />
        ))}
        <label className="flex h-11 items-center gap-2">
          <span className="sr-only">Angle in degrees</span>
          <input type="range" min={15} max={360} step={15} value={degrees} aria-valuetext={`${degrees} degrees`} onChange={(e) => setDegrees(Number(e.target.value))} className="h-11 w-24 accent-brand-600 sm:w-36" />
          <span className="w-10 tabular-nums text-ink">{degrees}°</span>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
        <Button variant="secondary" aria-label={`Measure q${q}`} title={explain({ gate: "MEASURE", q, luck: 0 })} icon={<Gauge className="size-4" aria-hidden />} onClick={() => onAdd({ gate: "MEASURE", q, luck: Math.random() })} className="px-3 font-semibold">
          Measure
        </Button>
        <Button variant="secondary" aria-label="Add divider" title={explain({ gate: "DIVIDER" })} icon={<span className="h-4 border-l-2 border-dashed border-current" aria-hidden />} onClick={() => onAdd({ gate: "DIVIDER" })} className="px-3 font-semibold">
          Divider
        </Button>
      </div>
      {n > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          {/* Picking the other end's qubit swaps the two. */}
          <OnQubit says="Control" n={n} value={control} onChange={(k) => setPair({ control: k, target: k === target ? control : target })} />
          <OnQubit says="Target" n={n} value={target} onChange={(k) => setPair({ control: k === control ? target : control, target: k })} />
        </div>
      )}
      {n > 1 && (
        <div className="mt-3 flex flex-wrap gap-1.5 sm:gap-2">
          {PAIR_GATES.map((gate) => (
            <Gate key={gate} name={gate} step={{ gate, control, target }} onAdd={onAdd} />
          ))}
        </div>
      )}
    </>
  );
}

const OnQubit = ({ says, label = says, n, value, onChange }: { says: string; label?: string; n: number; value: number; onChange: (q: number) => void }) => (
  <span className="flex items-center gap-2">
    <span aria-hidden>{says}</span>
    <Segmented label={label} value={String(value)} onChange={(v) => onChange(Number(v))} options={Array.from({ length: n }, (_, k) => ({ value: String(k), label: `q${k}` }))} />
  </span>
);

const Gate = ({ name, step, onAdd }: { name: string; step: Step; onAdd: (step: Step) => void }) => (
  <Button variant="secondary" aria-label={`Add ${stepName(step)}`} title={explain(step)} onClick={() => onAdd(step)} className="min-w-[46px] px-2 font-semibold sm:min-w-[50px] sm:px-3">
    {name}
  </Button>
);

const ROW = 44;

/** The circuit, one column a step: press one to go to that point, and to take that gate out. Steps not played yet are pale. */
function Strip({ c, results, onJump, onRemove, onMeasure }: { c: Circuit; results: ReadonlyMap<number, 0 | 1>; onJump: (to: number) => void; onRemove: (at: number) => void; onMeasure: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const focusOn = useRef<number | null>(null);
  const at = currentStep(c);
  const current = c.steps[at];
  // Taking out a gate can take the focused column or button with it: the keyboard goes on from the column now in its place.
  useEffect(() => {
    if (focusOn.current === null) return;
    box.current?.querySelectorAll("button")[Math.min(focusOn.current, c.steps.length)]?.focus({ preventScroll: true });
    focusOn.current = null;
  }, [c.steps]);
  // Only the strip moves, sideways: the page stays where the learner is.
  useEffect(() => {
    const on = box.current?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!on || !box.current) return;
    const { offsetLeft: from, offsetWidth: width } = on;
    const { scrollLeft: seen, clientWidth: room } = box.current;
    if (from < seen) box.current.scrollLeft = from;
    else if (from + width > seen + room) box.current.scrollLeft = from + width - room + 8;
  }, [c.pos, c.steps]);
  const qubits = Array.from({ length: c.n }, (_, k) => k);
  const column = (to: number, label: string, cell: (q: number) => React.ReactNode, link?: [number, number], divider?: boolean) => (
    <li key={to} className="shrink-0">
      <button type="button" aria-current={c.pos === to ? "step" : undefined} onClick={() => onJump(to)}
        aria-keyshortcuts={to ? "Delete" : undefined}
        onKeyDown={(e) => {
          if (!to || (e.key !== "Delete" && e.key !== "Backspace")) return;
          e.preventDefault();
          focusOn.current = to;
          onRemove(to - 1);
        }}
        className={cn("relative block min-w-[44px] rounded-[10px] hover:bg-bg-soft", c.pos === to && "bg-brand-100 hover:bg-brand-100", to > c.pos && "opacity-50")}>
        <span className="sr-only">{label}</span>
        {link && <span aria-hidden className="absolute left-1/2 w-0.5 -translate-x-1/2 bg-brand-600" style={{ top: Math.min(...link) * ROW + ROW / 2, height: Math.abs(link[0] - link[1]) * ROW }} />}
        {qubits.map((q) => (
          <span key={q} aria-hidden className="relative flex items-center justify-center px-1" style={{ height: ROW }}>
            <span className="absolute inset-x-0 top-1/2 border-t border-ink-4" />
            <span className="relative">{cell(q)}</span>
          </span>
        ))}
        {divider && <span aria-hidden className="absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dashed border-ink-3" />}
      </button>
    </li>
  );
  return (
    <>
      <div ref={box} className="relative mt-1 overflow-x-auto pb-2">
        <div className="flex w-max">
          <div aria-hidden className="pr-2 text-[13px] text-ink-3">
            {qubits.map((q) => (
              <span key={q} className="flex items-center" style={{ height: ROW }}>
                q{q}
              </span>
            ))}
          </div>
          <ol aria-label="Steps" className="flex">
            {column(0, "Go to the start", () => (
              <span className="bg-surface px-0.5 text-[12px] text-ink-3">|0⟩</span>
            ))}
            {c.steps.map((s, i) => column(i + 1, `Go to after step ${i + 1}: ${stepName(s)}${results.has(i) ? `, result ${results.get(i)}` : ""}`, (q) => <Mark step={s} q={q} result={results.get(i)} />, "control" in s ? [s.control, s.target] : undefined, s.gate === "DIVIDER"))}
          </ol>
        </div>
      </div>
      {/* Always its full height, so the gates below never move under a finger. */}
      <div className="flex min-h-10 flex-wrap items-center gap-2 text-[13px] text-ink-3">
        {current ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Trash2 className="size-4" aria-hidden />}
            onClick={() => {
              if (c.steps.length === 1) focusOn.current = 0;
              onRemove(at);
            }}
          >
            {/* A measurement has a second button beside this one, and a phone is narrow. */}
            <span>
              Remove <span className={cn(current.gate === "MEASURE" && "sr-only")}>{stepName(current)}</span>
            </span>
          </Button>
        ) : c.steps.length ? (
          "Tap a step to go to it or remove it."
        ) : (
          "The gates you add show here."
        )}
        {current?.gate === "MEASURE" && c.pos === c.goal && (
          <Button size="sm" variant="secondary" onClick={onMeasure}>
            Measure again
          </Button>
        )}
      </div>
    </>
  );
}

/** A step's sign on one qubit's wire. */
function Mark({ step, q, result }: { step: Step; q: number; /** A measurement's, once it's done. */ result?: 0 | 1 }) {
  if (step.gate === "DIVIDER") return null;
  if (step.gate === "MEASURE")
    return step.q === q ? (
      <span className={cn("flex h-8 min-w-[34px] items-center justify-center gap-1 rounded-[8px] border-[1.5px] px-1.5 text-[14px] font-semibold", result === undefined ? "border-ink-3 bg-surface text-ink-2" : "border-ink bg-ink text-white")}>
        <Gauge className="size-4" aria-hidden />
        {result}
      </span>
    ) : null;
  if (!("control" in step)) {
    if (step.q !== q) return null;
    return <span className="grid h-8 min-w-[34px] place-items-center rounded-[8px] border-[1.5px] border-brand-600 bg-surface px-1.5 text-[13px] font-semibold text-brand-700">{"degrees" in step ? `${step.gate} ${step.degrees}°` : step.gate}</span>;
  }
  if (q !== step.control && q !== step.target) return null;
  if (step.gate === "SWAP") return <span className="text-[22px] font-semibold leading-none text-brand-700">×</span>;
  if (step.gate === "CNOT" && q === step.target) return <span className="grid size-[26px] place-items-center rounded-full border-2 border-brand-600 bg-surface text-[18px] leading-none text-brand-700">+</span>;
  return <span className="block size-3 rounded-full bg-brand-600" />;
}

/** The chance of every result if all the qubits were measured now, and the amplitude behind it. */
function Results({ state, measured }: { state: State; /** What each measurement so far gave, in order. */ measured: string[] }) {
  const { results, entangled } = readState(state);
  return (
    <section aria-label="Measurement odds" className={cn("min-w-0 self-start", PINNED_ODDS)}>
      <h3 className="text-[15px] font-semibold text-ink">Measurement odds</h3>
      <p className={cn("mt-1 text-[13px] font-semibold", results.length > 1 ? KIND.superposition : KIND.definite)}>{results.length > 1 ? `Superposition of ${results.length} possible results.` : `Definite: ${results[0]} every time.`}</p>
      {state.re.length > 2 && <p className={cn("text-[13px] font-semibold", entangled ? KIND.entangled : KIND.definite)}>{entangled ? "Entangled: the qubits can't be described one by one." : "Not entangled: each qubit has its own arrow."}</p>}
      {measured.length > 0 && <p className="text-[13px] font-semibold text-ink">Measured: {measured.join(", ")}</p>}
      <ul className="mt-2 grid gap-1.5">
        {oddsOf(state).map((o) => (
          <li key={o.label} className="grid grid-cols-[48px_minmax(0,1fr)_40px] items-center gap-x-2 text-[13px] tabular-nums">
            <span className="font-mono text-ink">{o.label}</span>
            <span aria-hidden className="h-3 overflow-hidden rounded-full bg-line">
              <span className="block h-full rounded-full bg-brand-600" style={{ width: `${(o.chance * 100).toFixed(1)}%` }} />
            </span>
            <span className="text-right font-semibold text-ink">{Math.round(o.chance * 100)}%</span>
            <span className="col-start-2 col-end-4 text-[12px] text-ink-3">amplitude {o.amplitude}</span>
          </li>
        ))}
      </ul>
      {state.re.length > 2 && <p className="mt-2 text-[12px] text-ink-3">Labels read right to left, as in Qiskit: in |10⟩, q0 is 0 and q1 is 1.</p>}
    </section>
  );
}

const Pairs = ({ items }: { items: [string, string][] }) => (
  <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
    {items.map(([name, says]) => (
      <div key={name} className="text-[13.5px] leading-snug">
        <dt className="inline font-semibold text-ink">{name}</dt> <dd className="inline text-ink-2">{says}</dd>
      </div>
    ))}
  </dl>
);
const READING: [string, string][] = [
  ["Height", "sets the odds. The top is always 0, the bottom always 1, and the equator 50/50."],
  ["Around the equator", "is the phase. One measurement can't show it, but an H afterwards turns it into odds."],
  ["Length", "drops below 1 when a qubit is entangled. At 0 it has no direction of its own: only the group has one."],
  ["Definite", "means only one result is possible: the arrow points straight up or straight down."],
  ["Superposition", "means more than one result is possible: the arrow is anywhere between the top and the bottom."],
  ["Entangled", "means the qubits' results are linked, so you can't describe one without the other."],
];
const TURNS: [string, string][] = [
  ["X", "half a turn round x: the top and bottom swap"],
  ["Y", "half a turn round y: the top and bottom swap"],
  ["Z", "half a turn round up-down: |+⟩ and |−⟩ swap"],
  ["H", "half a turn round the line between x and up: the top and |+⟩ swap"],
  ["S", "a quarter turn round up-down"],
  ["T", "an eighth of a turn round up-down"],
  ["RX, RY, RZ", "any angle round x, y or up-down"],
  ["CNOT", "an X on the target where the control is 1"],
  ["CZ", "a sign flip where both are 1"],
  ["SWAP", "two qubits trade places"],
  ["Measure", "gives 0 or 1 by the odds and leaves the qubit there, with any partner it settles"],
  ["Divider", "a dashed line between stages: it changes nothing"],
];
