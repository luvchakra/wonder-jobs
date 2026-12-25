import { iconImage } from "@/server/brandMark";

export const runtime = "nodejs";

/**
 * PWA manifest icon (512×512, purpose "maskable"): the mark is as large as fits inside the maskable
 * safe zone (a centred circle, 80% of the canvas) — its wing tips inside that circle — so it fills
 * the installed icon without any launcher mask (circle, squircle, rounded square) clipping it.
 * Served at a fixed path so manifest.ts can reference it.
 */
export const GET = () => iconImage(512, 300, { inset: Math.round(512 * 0.15), maskable: true });
