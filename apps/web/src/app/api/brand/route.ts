import { NextResponse } from "next/server";
import { assistantName, brandColors, brandName } from "@/domain/platform/brand";
import { loadBrand } from "@/server/platform/brand";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The product's name, assistant and main colour, for our own things that aren't pages of the site (the browser helper). Public: it is on every page. */
export async function GET() {
  const b = await loadBrand();
  return NextResponse.json({ name: brandName(b), assistant: assistantName(b), color: brandColors(b)?.scale[600] ?? null }, { headers: { "cache-control": "public, max-age=300, s-maxage=60, stale-while-revalidate=300" } });
}
