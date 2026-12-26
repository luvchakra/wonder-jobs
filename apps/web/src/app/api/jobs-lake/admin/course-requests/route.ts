import { NextResponse } from "next/server";
import { z } from "zod";
import { REQUEST_STATUSES, type RequestStatus } from "@/domain/skills/courseRequests";
import { HiringError } from "@/server/hiring";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { json, readJson } from "@/server/jobslake/http";
import { allRequests, answerRequest, REQUESTS_LIMIT } from "@/server/skillup/courseRequests";
import { COURSES } from "@/server/skillup/courses";

export const runtime = "nodejs";

/** Admin → Courses → Requests: the courses members asked for, newest first, and the courses one can be answered with. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  return json({ rows: await allRequests(), limit: REQUESTS_LIMIT, courses: COURSES.map((c) => ({ slug: c.slug, title: c.title })) });
}

const Body = z.object({ id: z.string().uuid(), status: z.enum(REQUEST_STATUSES.map((s) => s.id) as [RequestStatus, ...RequestStatus[]]), course: z.string().max(120).optional() });

/** Say where a request stands; the member sees it. Platform admins only; audited. */
export async function POST(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = Body.safeParse(await readJson(req));
  if (!b.success) return jlError("INVALID_REQUEST", "Name the request and where it stands.", 400);
  try {
    if (!(await answerRequest(a.actor, b.data.id, b.data.status, b.data.course))) return jlError("NOT_FOUND", "That request is gone.", 404);
  } catch (e) {
    if (e instanceof HiringError) return jlError("INVALID_REQUEST", e.message, 400);
    throw e;
  }
  return json({ ok: true });
}
