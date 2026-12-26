import { NextResponse } from "next/server";
import { z } from "zod";
import { FOUNDING_MAX } from "@/domain/network/founding";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { json, readJson } from "@/server/jobslake/http";
import { changeFounding, foundingList } from "@/server/network/founding";

export const runtime = "nodejs";

/** Admin → Founding members: the rule, and the members in the order they joined. Platform admins only. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  return json(await foundingList());
}

const number = z.number().int().positive();
const Body = z.union([
  z.object({ on: z.boolean() }).strict(),
  z.object({ limit: number.max(FOUNDING_MAX) }).strict(),
  z.object({ leaveOut: number }).strict(),
  z.object({ putBack: number }).strict(),
]);

/** Change the rule: on or off, how many, or one member left out or put back. Platform admins only; audited. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = Body.safeParse(await readJson(req));
  if (!b.success) return jlError("INVALID_REQUEST", `Say what to change: a number of members from 1 to ${FOUNDING_MAX}, on or off, or one member.`, 400);
  return json({ rule: await changeFounding(b.data, a.actor) });
}
