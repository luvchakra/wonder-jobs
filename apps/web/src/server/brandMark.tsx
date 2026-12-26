import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { cardColors } from "@/domain/platform/brand";
import { brandPicture, loadBrand } from "@/server/platform/brand";
import { envIconBand } from "@/server/envIconBand";

/**
 * The product's icon as a data URI, for the generated icon and preview routes (`next/og` can't read from `public/` by
 * path): the one uploaded in Admin → Settings → Branding, else the built-in mark, read once per server instance.
 */
let builtIn: string | null = null;

async function mark(): Promise<{ uri: string; own: boolean }> {
  const own = await brandPicture("icon").catch(() => null);
  if (own) return { uri: `data:image/png;base64,${own.toString("base64")}`, own: true };
  builtIn ??= `data:image/png;base64,${fs.readFileSync(path.join(process.cwd(), "public", "brand", "wonderstar-mark-square.png")).toString("base64")}`;
  return { uri: builtIn, own: false };
}

/** What a share preview is drawn with: the icon, the background and the highlight. Its words follow the name by themselves (lib/brand/jsx). */
export async function previewBrand(angle = 140) {
  const brand = await loadBrand();
  return { mark: (await mark()).uri, ...cardColors(brand, angle) };
}

/**
 * An app icon on white, with the test deployment's band. The built-in mark is drawn at `builtInEdge`; an uploaded icon
 * is a finished square, so it fills the canvas, or the safe zone of a maskable one.
 */
export async function iconImage(size: number, builtInEdge: number, { inset = 0, radius = 0, maskable = false }: { inset?: number; radius?: number; maskable?: boolean } = {}): Promise<ImageResponse> {
  const { uri, own } = await mark();
  const edge = !own ? builtInEdge : maskable ? Math.round(size * 0.62) : size;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#FFFFFF", position: "relative", ...(radius ? { borderRadius: radius } : {}) }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws a plain img */}
        <img src={uri} alt="" width={edge} height={edge} />
        {envIconBand(size, inset)}
      </div>
    ),
    { width: size, height: size },
  );
}
