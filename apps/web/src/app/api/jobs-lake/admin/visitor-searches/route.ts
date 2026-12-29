import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/jobslake/access";
import { json } from "@/server/jobslake/http";
import { visitorReport } from "@/server/visitorFind";

export const runtime = "nodejs";

/** Admin → Overview → Visitor searches: counts of what people searched without an account. Platform admins only; never who. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  return json(await visitorReport());
}
