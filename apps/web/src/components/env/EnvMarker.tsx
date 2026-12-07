import { envLabel } from "@/lib/envLabel";

/**
 * A fixed "TEST" pill on every page of a non-production deployment, so the test site is never mistaken for the
 * real one. Renders nothing in production (no NEXT_PUBLIC_WJ_ENV_LABEL). It ignores clicks, so it never covers a control.
 */
export function EnvMarker() {
  const label = envLabel();
  if (!label) return null;
  return (
    <div
      aria-label={`${label} environment`}
      role="note"
      className="pointer-events-none fixed left-2 z-[2147483000] rounded-full bg-[#d92d20] px-2.5 py-0.5 text-[12px] font-semibold tracking-wide text-white shadow-md"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)" }}
    >
      {label}
    </div>
  );
}
