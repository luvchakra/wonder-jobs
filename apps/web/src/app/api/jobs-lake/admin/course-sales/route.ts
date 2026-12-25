import { NextResponse } from "next/server";
import { inOrder } from "@/domain/skills/courseControl";
import { jlError, requireAdmin } from "@/server/jobslake/access";
import { audit } from "@/server/jobslake/core";
import { badJson, json, readJson } from "@/server/jobslake/http";
import { adminControl, CourseControlError, saveCoupons } from "@/server/skillup/catalogue";
import { COURSES } from "@/server/skillup/courses";
import { declineRefund, paymentsMode, PurchaseError, purchasesReady, refundPurchase, salesReport } from "@/server/skillup/purchases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Courses sold, refunds asked for and the coupons. Orders only, never who bought. Platform admins only. */
export async function GET() {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const [control, payments, ready] = await Promise.all([adminControl(), paymentsMode(), purchasesReady()]);
  return json({ report: ready ? await salesReport() : null, payments, coupons: control.coupons ?? [], courses: inOrder(COURSES, control.order).map((c) => ({ slug: c.slug, title: control.courses[c.slug]?.title ?? c.title })) });
}

/** PUT { do: "coupons", coupons } | { do: "refund" | "decline", orderId }. A refund gives the money back at Razorpay. Audited. */
export async function PUT(req: Request) {
  const a = await requireAdmin();
  if (a instanceof NextResponse) return a;
  const b = (await readJson(req, 128_000)) as { do?: unknown; orderId?: unknown; coupons?: unknown } | null;
  if (!b) return badJson();
  try {
    if (b.do === "coupons") {
      const { coupons = [] } = await saveCoupons(b.coupons);
      await audit(a.actor, "skillup.coupons", undefined, { codes: coupons.map((c) => `${c.code} ${c.percent}%`) });
      return json({ coupons });
    }
    if ((b.do !== "refund" && b.do !== "decline") || typeof b.orderId !== "string") return badJson();
    await audit(a.actor, `skillup.${b.do}`, undefined, { order: b.orderId });
    await (b.do === "refund" ? refundPurchase(b.orderId) : declineRefund(b.orderId));
    return json({ report: await salesReport() });
  } catch (e) {
    if (e instanceof CourseControlError) return jlError("INVALID_REQUEST", e.message, 400);
    if (e instanceof PurchaseError) return jlError("INVALID_REQUEST", e.message, e.status);
    throw e;
  }
}
