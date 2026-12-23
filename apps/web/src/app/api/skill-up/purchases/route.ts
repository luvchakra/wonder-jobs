import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/server/auth";
import { rateLimit } from "@/server/rateLimit";
import { askRefund, confirmPurchase, myPurchase, PurchaseError, quote, startPurchase } from "@/server/skillup/purchases";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "cache-control": "no-store" };

const Id = z.string().trim().min(4).max(80).regex(/^[A-Za-z0-9_]+$/);
const Course = z.string().trim().min(1).max(120);
const Coupon = z.string().max(60).optional();
const Body = z.discriminatedUnion("do", [
  z.object({ do: z.literal("price"), course: Course, coupon: Coupon }).strict(),
  z.object({ do: z.literal("buy"), course: Course, coupon: Coupon }).strict(),
  z.object({ do: z.literal("confirm"), orderId: Id, paymentId: Id, signature: z.string().trim().regex(/^[a-f0-9]{64}$/) }).strict(),
  z.object({ do: z.literal("refund"), orderId: Id, reason: z.string().max(500).optional() }).strict(),
]);

/** GET ?course=<slug>: this member's own purchase of a course, or null. */
export async function GET(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const rl = rateLimit(`skill-up-purchase:${session.tenantId}`, { capacity: 40, refillPerSec: 0.5 });
  if (!rl.ok) return NextResponse.json({ error: "Too many requests. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  try {
    return NextResponse.json({ purchase: await myPurchase(session, new URL(req.url).searchParams.get("course") ?? "") }, { headers });
  } catch (e) {
    console.error("[skill-up] purchase read failed:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: "Your purchase couldn't be opened just now." }, { status: 503, headers });
  }
}

/**
 * POST: what a course costs with a coupon, the order Razorpay's window opens with, its confirmation, or a refund asked
 * for. The amount is always the server's; a course opens only when Razorpay says its order is paid.
 */
export async function POST(req: Request) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Something was wrong with that request." }, { status: 400, headers });
  const b = parsed.data;
  // Slow enough that coupon codes can't be guessed.
  const rl = rateLimit(`skill-up-${b.do === "confirm" ? "confirm" : "buy"}:${session.tenantId}`, { capacity: 12, refillPerSec: 0.1 });
  if (!rl.ok) return NextResponse.json({ error: "Too many tries. Give it a minute." }, { status: 429, headers: { "retry-after": String(rl.retryAfterSec) } });
  try {
    if (b.do === "price") return NextResponse.json(await quote(session, b.course, b.coupon), { headers });
    if (b.do === "buy") return NextResponse.json({ ...(await startPurchase(session, b.course, b.coupon)), email: session.email ?? null }, { headers });
    if (b.do === "confirm") return NextResponse.json(await confirmPurchase(session, b), { headers });
    return NextResponse.json({ purchase: await askRefund(session, b.orderId, b.reason) }, { headers });
  } catch (e) {
    if (e instanceof PurchaseError) return NextResponse.json({ error: e.message }, { status: e.status, headers });
    console.error(`[skill-up] purchase ${b.do} failed:`, e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ error: b.do === "confirm" ? "Your payment is being confirmed. The course opens once Razorpay confirms it." : "That didn't work just now. Try again shortly." }, { status: 500, headers });
  }
}
