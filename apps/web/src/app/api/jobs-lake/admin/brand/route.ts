import { NextResponse } from "next/server";
import { z } from "zod";
import { publicBrand } from "@/domain/platform/brand";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json } from "@/server/jobslake/http";
import { loadBrand, saveBrand } from "@/server/platform/brand";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The product's branding, with who set it. Platform admins only. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  return json({ brand: await loadBrand() });
}

const picture = z.string().max(500_000).nullable().optional();
const Body = z.object({
  fields: z.record(z.string(), z.union([z.string().max(400), z.boolean(), z.null()])),
  pictures: z.object({ logo: picture, logoDark: picture, icon: picture }).default({}),
});

/** Save the branding for everyone. Audited; the record names what is set, never a picture. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const raw: unknown = await req.json().catch(() => null);
  if (!raw) return badJson();
  const body = Body.safeParse(raw);
  if (!body.success) return jlError("INVALID_REQUEST", "The branding couldn't be read. Reload the page and try again.", 400);
  const saved = await saveBrand(body.data, a.actor);
  if (!saved.ok) return jlError("INVALID_REQUEST", saved.problem, 400);
  await audit(a.actor, "brand.update", undefined, { ...publicBrand(saved.brand) });
  return json({ brand: saved.brand });
}
