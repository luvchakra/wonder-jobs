import { NextResponse } from "next/server";
import { cleanRules } from "@/domain/skills/study";
import { inOrder } from "@/domain/skills/courseControl";
import { requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json, readJson } from "@/server/jobslake/http";
import { adminControl } from "@/server/skillup/catalogue";
import { COURSES } from "@/server/skillup/courses";
import { saveTestRules, testRules } from "@/server/skillup/study";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The rules of every Skill Up quiz, assessment and exam, and the courses they apply to. Platform admins only. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const [rules, control] = await Promise.all([testRules(), adminControl()]);
  return json({ rules, courses: inOrder(COURSES, control.order).map(({ slug, title }) => ({ slug, title: control.courses[slug]?.title ?? title })) });
}

/** Saves them for everyone. A test someone is sitting keeps the time, pass mark and marking it started with. Audited. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const body = (await readJson(req)) as { rules?: unknown } | null;
  if (!body?.rules) return badJson();
  const before = await testRules();
  const rules = await saveTestRules({ ...before, ...cleanRules({ ...before, ...(body.rules as object) }) });
  const changed = Object.fromEntries(Object.entries(rules).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof typeof before])));
  await audit(a.actor, "skillup.rules", undefined, changed);
  return json({ rules });
}
