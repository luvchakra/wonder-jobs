import { envLabel } from "@/lib/envLabel";

/**
 * The red label band across the foot of an app icon on a non-production deployment (owner, 2026-12-07), so an
 * installed test app can't be confused with the real one. Null in production. `size` is the icon's edge in px;
 * `inset` lifts the band inside a maskable icon's safe zone.
 */
export function envIconBand(size: number, inset = 0) {
  const label = envLabel();
  if (!label) return null;
  const h = Math.round((size - 2 * inset) * 0.26);
  return (
    <div
      style={{
        position: "absolute",
        left: inset,
        right: inset,
        bottom: inset,
        height: h,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#d92d20",
        color: "#FFFFFF",
        fontSize: Math.round(h * 0.7),
        fontWeight: 700,
        letterSpacing: Math.max(1, Math.round(size / 100)),
      }}
    >
      {label}
    </div>
  );
}
