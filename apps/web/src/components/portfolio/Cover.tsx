import css from "./portfolio.module.css";

/** A small number stream from a word, so the same project always gets the same picture. */
function stream(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return ((h >>> 0) % 1000) / 1000;
  };
}
const W = 600;
const H = 400;
const TONES = ["var(--accent)", "var(--tone2)", "var(--tone3)", "var(--ink)"];

function Tiles({ r }: { r: () => number }) {
  const s = 100;
  return Array.from({ length: 24 }, (_, i) => {
    const x = (i % 6) * s;
    const y = Math.floor(i / 6) * s;
    const turn = Math.floor(r() * 4) * 90;
    const kind = r();
    const fill = TONES[Math.floor(r() * 3.35)];
    return (
      <g key={i} transform={`translate(${x} ${y}) rotate(${turn} 50 50)`} style={{ fill }}>
        {kind < 0.5 ? <path d="M0 0H100A100 100 0 0 1 0 100Z" /> : kind < 0.72 ? <circle cx="50" cy="50" r="50" /> : kind < 0.9 ? <path d="M0 0H100V50H0Z" /> : null}
      </g>
    );
  });
}
function Arcs({ r }: { r: () => number }) {
  const left = r() < 0.5;
  return Array.from({ length: 7 }, (_, i) => <circle key={i} cx={left ? 0 : W} cy={H} r={560 - i * 76} style={{ fill: i % 2 ? "var(--tone3)" : TONES[i === 4 ? 3 : i === 2 ? 1 : 0] }} />);
}
function Bars({ r }: { r: () => number }) {
  return Array.from({ length: 12 }, (_, i) => {
    const h = 60 + r() * 320;
    return <rect key={i} x={i * 50} y={H - h} width={50} height={h} style={{ fill: TONES[Math.floor(r() * 3.3)] }} />;
  });
}
function Bands({ r }: { r: () => number }) {
  let x = -260;
  return Array.from({ length: 14 }, (_, i) => {
    const w = 24 + r() * 76;
    const at = x;
    x += w;
    return <path key={i} d={`M${at} ${H}L${at + 260} 0H${at + 260 + w}L${at + w} ${H}Z`} style={{ fill: TONES[Math.floor(r() * 3.3)] }} />;
  });
}
function Discs({ r }: { r: () => number }) {
  return Array.from({ length: 5 }, (_, i) => <circle key={i} cx={60 + i * 120} cy={110 + r() * 180} r={70 + r() * 90} style={{ fill: TONES[i % 3], mixBlendMode: "var(--blend)" as "multiply" }} />);
}
const KINDS = [Tiles, Arcs, Bars, Bands, Discs];

/** A drawn cover in the page's own colours, for work without a picture (and a page without a photo). Decoration, so it says nothing. */
export function Cover({ seed, tiles }: { seed: string; /** Always the tiled one (beside a name). */ tiles?: boolean }) {
  const r = stream(seed);
  const Kind = tiles ? Tiles : KINDS[Math.floor(r() * KINDS.length)];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden className={css.cover}>
      <rect width={W} height={H} style={{ fill: "var(--tone3)" }} />
      <Kind r={r} />
    </svg>
  );
}
