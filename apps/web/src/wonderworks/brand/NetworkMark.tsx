/**
 * WonderWorks Network's own picture, the same everywhere Network is named (owner, 2026-12-23: "I like overlapping rings.
 * Give the two rings different colors, a bit of shadow to make it look nice"): two linked rings, one in the Look's accent
 * and one pink, on a soft shadow. Its colours are its own, so it needs a light ground and ignores the text colour.
 * In a row of plain icons it is NetworkIcon, below.
 */
export function NetworkMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} style={{ overflow: "visible", filter: "drop-shadow(0 1.5px 1.5px rgba(36, 16, 107, 0.32))" }} aria-hidden>
      <g fill="none" strokeWidth="2.4">
        <circle cx="15.5" cy="12" r="6" stroke={PINK} />
        <circle cx="8.5" cy="12" r="6" stroke="var(--wj-brand-600)" />
        {/* The pink ring passes back over the other where they cross at the top, so the two are linked. */}
        <path d="M10.107 9.37A6 6 0 0 1 14.665 6.058" stroke={PINK} />
      </g>
    </svg>
  );
}

/**
 * The same two linked rings as one of the top bar's icons (owner, 2026-12-29: "Redesign the network icon so it doesn't look
 * odd in the row"): drawn like the icons beside it, in the text's colour with their line, and as tall as they are, so the
 * rings lean. Each ring breaks where the other passes over it.
 */
export function NetworkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M10.98 8.81A6.5 6.5 0 1 1 6.12 9.17" />
      <path d="M13.02 15.19A6.5 6.5 0 1 1 17.88 14.83" />
    </svg>
  );
}

/** Fixed, not a token: the second UI's tokens turn pink into its one accent, and the rings must stay two colours. */
const PINK = "#e11d74";
