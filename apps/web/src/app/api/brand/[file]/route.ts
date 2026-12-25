import { brandPicture, type BrandPicture } from "@/server/platform/brand";

export const runtime = "nodejs";

const FILES: Record<string, BrandPicture> = { logo: "logo", "logo-dark": "logoDark", icon: "icon" };

/** The branding's own pictures, as uploaded (Admin → Settings → Branding). Public, like the pages they are on. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const bytes = Object.hasOwn(FILES, file) ? await brandPicture(FILES[file]) : null;
  if (!bytes) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  // The address carries the picture's version (`?v=`), so it may be kept for good.
  return new Response(new Uint8Array(bytes), { headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" } });
}
