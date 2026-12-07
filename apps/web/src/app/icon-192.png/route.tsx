import { ImageResponse } from "next/og";
import { brandMarkDataUri } from "@/server/brandMark";
import { envIconBand } from "@/server/envIconBand";

export const runtime = "nodejs";

/** PWA manifest icon (192×192, purpose "any"). Served at a fixed path so manifest.ts can reference it. */
export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#FFFFFF",
          position: "relative",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={brandMarkDataUri()} alt="" width={136} height={136} />
        {envIconBand(192)}
      </div>
    ),
    { width: 192, height: 192 },
  );
}
