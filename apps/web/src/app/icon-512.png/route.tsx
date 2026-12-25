import { iconImage } from "@/server/brandMark";

export const runtime = "nodejs";

/** PWA manifest icon (512×512, purpose "any"). Served at a fixed path so manifest.ts can reference it. */
export const GET = () => iconImage(512, 360);
