/**
 * Find, seen from Network (owner, 2026-12-29: "the magnifying glass somehow should show that it's not a generic find in the
 * network, but it's a find option that was there for job"): a magnifying glass with a briefcase in its lens. Drawn like the
 * top bar's other icons: the text's colour, their line and their height.
 */
export function FindJobsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="10.75" cy="10.75" r="8.5" />
      <path d="M21.75 21.75l-4.9-4.9" />
      <rect x="5.9" y="8.7" width="9.7" height="6.3" rx="1.3" fill="currentColor" stroke="none" />
      <path d="M9 8.7v-.9a1 1 0 0 1 1-1h1.5a1 1 0 0 1 1 1v.9" strokeWidth="1.5" />
    </svg>
  );
}
