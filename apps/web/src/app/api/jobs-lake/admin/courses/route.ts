import { NextResponse } from "next/server";
import type { CourseControl } from "@/domain/skills/courseControl";
import { getPlansConfig } from "@/server/billing/plansConfig";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json, readJson } from "@/server/jobslake/http";
import { adminControl, CourseControlError, saveAccess, saveCourse, saveOrder } from "@/server/skillup/catalogue";
import { mediaKeys } from "@/server/skillup/courseMedia";
import { COURSES } from "@/server/skillup/courses";
import { paymentsMode, purchasesReady } from "@/server/skillup/purchases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Every Skill Up course as published, and what the admin has set for each. Platform admins only. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const [control, keys, { plans }, payments] = await Promise.all([adminControl(), mediaKeys(), getPlansConfig(), paymentsMode()]);
  return json({ courses: COURSES, control, videosReady: !!keys, plans: { pro: plans.pro.label, max: plans.max.label }, payments });
}

/**
 * PUT { do: "course", slug, setting } | { do: "access", slugs, setting } | { do: "order", slugs }. Applies to every
 * member within a minute. Audited, with how many people were chosen, never who.
 */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = (await readJson(req, 128_000)) as { do?: unknown; slug?: unknown; slugs?: unknown; setting?: unknown } | null;
  if (!b) return badJson();
  try {
    let control: CourseControl;
    // Never put a price on a course while a purchase couldn't be kept.
    if ((b.setting as { access?: unknown } | undefined)?.access === "buy" && !(await purchasesReady())) return jlError("INVALID_REQUEST", "Prices can't be used yet: the database update for purchases hasn't been run.", 409);
    if (b.do === "course") {
      control = await saveCourse(b.slug, b.setting);
      const { people, ...rest } = control.courses[b.slug as string] ?? {};
      await audit(a.actor, "skillup.course", undefined, { course: b.slug, ...rest, ...(people ? { people: people.length } : {}) });
    } else if (b.do === "access") {
      control = await saveAccess(b.slugs, b.setting);
      const { access, plan, people, pricing } = control.courses[(b.slugs as string[])[0]];
      await audit(a.actor, "skillup.access", undefined, { courses: b.slugs, access, ...(plan ? { plan } : {}), ...(pricing ? { pricing } : {}), ...(people ? { people: people.length } : {}) });
    } else if (b.do === "order") {
      control = await saveOrder(b.slugs);
      await audit(a.actor, "skillup.order");
    } else return badJson();
    return json({ control });
  } catch (e) {
    if (e instanceof CourseControlError) return jlError("INVALID_REQUEST", e.message, 400);
    throw e;
  }
}
