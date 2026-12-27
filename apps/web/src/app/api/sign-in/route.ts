import { after, NextResponse } from "next/server";
import { clientAddress } from "@/server/activityWatch";
import { saveMemberSource } from "@/server/memberSource";
import { signInGate } from "@/server/signInGate";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Sign-up, emailed links, password resets and password sign-in, from the browser's auth client (server/signInGate.ts). Public by nature: nobody has a session yet. */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const what = q.get("do");
  const asked = (await req.json().catch(() => null)) as { email?: unknown; came_from?: unknown } | null;
  const { status, body } = await signInGate(what, asked, q.get("redirect_to"), clientAddress(req.headers));
  // Where a new account came from, once the answer is on its way: it never holds up or fails a sign-up.
  const email = asked?.email;
  if (status < 300 && (what === "signup" || what === "otp") && asked?.came_from && typeof email === "string") after(() => saveMemberSource({ email }, asked.came_from));
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}
