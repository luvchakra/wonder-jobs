import { NextResponse } from "next/server";
import { clientAddress } from "@/server/activityWatch";
import { signInGate } from "@/server/signInGate";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Sign-up, emailed links, password resets and password sign-in, from the browser's auth client (server/signInGate.ts). Public by nature: nobody has a session yet. */
export async function POST(req: Request) {
  const q = new URL(req.url).searchParams;
  const { status, body } = await signInGate(q.get("do"), await req.json().catch(() => null), q.get("redirect_to"), clientAddress(req.headers));
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}
