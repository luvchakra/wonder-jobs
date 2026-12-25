import { layersOf, type CircuitStep, type ReadingBlock } from "@/domain/skills/reading";

type Of<K extends string> = Extract<ReadingBlock, Record<K, unknown>>;

const Caption = ({ children }: { children: React.ReactNode }) => <figcaption className="mt-2 text-[13px] leading-snug text-ink-3">{children}</figcaption>;
const frame = "rounded-[14px] border border-line bg-bg-soft p-4";
const percent = (n: number) => `${Math.round(n * 100)}%`;

/** The chance of each result, as bars with their numbers. */
export function ChanceBars({ bars, caption }: Of<"bars">) {
  return (
    <figure className={frame}>
      <ul className="flex flex-col gap-2">
        {bars.map(([label, chance]) => (
          <li key={label} className="flex items-center gap-3 text-[14px] text-ink-2">
            <span className="w-7 shrink-0 text-right font-mono">{label}</span>
            <span className="h-5 flex-1 overflow-hidden rounded-[6px] bg-line" aria-hidden>
              <span className="block h-full rounded-[6px] bg-brand-600" style={{ width: percent(chance) }} />
            </span>
            <span className="w-11 shrink-0 tabular-nums">{percent(chance)}</span>
          </li>
        ))}
      </ul>
      <Caption>{caption}</Caption>
    </figure>
  );
}

const R = 62;
/** A point on the sphere as seen from slightly above and to the side: x comes towards the reader, y goes right, z goes up. */
const project = (theta: number, phi: number) => {
  const [t, p] = [(theta * Math.PI) / 180, (phi * Math.PI) / 180];
  const [x, y, z] = [Math.sin(t) * Math.cos(p), Math.sin(t) * Math.sin(p), Math.cos(t)];
  return { x: R * (y - 0.45 * x), y: R * (0.28 * x - z) };
};

/** One small sphere for each state, its arrow pointing at the state. */
export function BlochSpheres({ bloch, caption }: Of<"bloch">) {
  return (
    <figure className={frame}>
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-3">
        {bloch.map((s) => {
          const at = project(s.theta, s.phi);
          return (
            <li key={s.label} className="flex flex-col items-center">
              <svg viewBox="-84 -84 168 168" className="size-32 text-ink-4" role="img" aria-label={`${s.label}: ${s.theta}° down from the top${s.theta % 180 ? `, ${s.phi}° around` : ""}`}>
                <circle r={R} fill="none" stroke="currentColor" strokeWidth="1.5" />
                <ellipse rx={R} ry={R * 0.28} fill="none" stroke="currentColor" strokeDasharray="3 4" />
                <line y1={-R} y2={R} stroke="currentColor" strokeDasharray="3 4" />
                <text y={-R - 8} textAnchor="middle" className="fill-ink-3 text-[13px]">
                  0
                </text>
                <text y={R + 18} textAnchor="middle" className="fill-ink-3 text-[13px]">
                  1
                </text>
                <line x2={at.x} y2={at.y} className="stroke-brand-600" strokeWidth="4" strokeLinecap="round" />
                <circle cx={at.x} cy={at.y} r="6.5" className="fill-brand-600" />
              </svg>
              <span className="font-mono text-[14px] font-semibold text-ink">{s.label}</span>
            </li>
          );
        })}
      </ul>
      <Caption>{caption}</Caption>
    </figure>
  );
}

const STEP = 58;
const ROW = 54;
const said = (s: CircuitStep, wires: string[]) => ("gate" in s ? `${s.gate} on ${wires[s.on]}` : "cnot" in s ? `CNOT from ${wires[s.cnot[0]]} to ${wires[s.cnot[1]]}` : `measure ${wires[s.measure]}`);

/** A circuit: one line for each qubit, its steps from left to right, those that can run together one above the other. */
export function CircuitDrawing({ circuit: { wires, steps }, caption }: Of<"circuit">) {
  const layers = layersOf(steps);
  const width = 50 + STEP * (Math.max(...layers) + 1) + 10;
  const x = (i: number) => 50 + STEP * layers[i] + STEP / 2;
  const y = (w: number) => ROW * w + ROW / 2;
  return (
    <figure className={frame}>
      <svg viewBox={`0 0 ${width} ${ROW * wires.length}`} style={{ width, maxWidth: "100%" }} className="mx-auto block h-auto" role="img" aria-label={`Circuit: ${steps.map((s) => said(s, wires)).join(", then ")}`}>
        {wires.map((w, i) => (
          <g key={w}>
            <text x="4" y={y(i) + 5} className="fill-ink-2 font-mono text-[14px]">
              {w}
            </text>
            <line x1="34" x2={width - 4} y1={y(i)} y2={y(i)} className="stroke-ink-4" strokeWidth="1.5" />
          </g>
        ))}
        {steps.map((s, i) => {
          if ("cnot" in s) {
            const [c, t] = s.cnot.map(y);
            return (
              <g key={i} className="stroke-brand-600" strokeWidth="2.5">
                <line x1={x(i)} x2={x(i)} y1={c} y2={t + (t > c ? 13 : -13)} />
                <circle cx={x(i)} cy={c} r="6" className="fill-brand-600" />
                <circle cx={x(i)} cy={t} r="13" fill="none" />
                <line x1={x(i) - 13} x2={x(i) + 13} y1={t} y2={t} />
              </g>
            );
          }
          const at = y("gate" in s ? s.on : s.measure);
          return (
            <g key={i}>
              <rect x={x(i) - 18} y={at - 18} width="36" height="36" rx="8" className={"gate" in s ? "fill-brand-600" : "fill-surface stroke-ink-3"} strokeWidth="1.5" />
              {"gate" in s ? (
                <text x={x(i)} y={at + 6} textAnchor="middle" className="fill-white text-[17px] font-semibold">
                  {s.gate}
                </text>
              ) : (
                <path d={`M${x(i) - 10} ${at + 7} a10 10 0 0 1 20 0 M${x(i)} ${at + 7} l7 -13`} fill="none" className="stroke-ink-2" strokeWidth="1.8" strokeLinecap="round" />
              )}
            </g>
          );
        })}
      </svg>
      <Caption>{caption}</Caption>
    </figure>
  );
}
