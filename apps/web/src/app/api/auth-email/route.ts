import { after } from "next/server";
import { readAuthEmail, sendAuthEmail, signedByAuth } from "@/server/authEmail";
import { routeFailed } from "@/server/platform/crash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Supabase Auth waits five seconds, then tells the person it failed. Answer before that; a slow mailbox finishes after. */
const ANSWER_MS = 3_500;

/** In the shape Supabase Auth reads a hook's failure from. */
const refuse = (status: number, message: string) => Response.json({ error: { http_code: status, message } }, { status });

/** Supabase Auth's Send Email Hook: writes and sends one sign-in email (server/authEmail.ts). */
export async function POST(req: Request) {
  const body = await req.text();
  if (!signedByAuth(req.headers, body, process.env.AUTH_EMAIL_HOOK_SECRET)) return refuse(401, "Not signed by Supabase Auth.");
  let raw: unknown = null;
  try {
    raw = JSON.parse(body);
  } catch {
    // Read as an empty request below.
  }
  const payload = readAuthEmail(raw);
  if (!payload.success) return refuse(400, "The request couldn't be read.");

  const sending = sendAuthEmail(payload.data).then((r) => {
    if (!r.sent) routeFailed("sign-in email not sent", new Error(r.reason ?? "unknown"));
    return r;
  });
  after(() => sending);
  const result = await Promise.race([sending, new Promise<null>((r) => setTimeout(() => r(null), ANSWER_MS))]);
  return result && !result.sent ? refuse(500, "The email couldn't be sent. Try again in a moment.") : Response.json({});
}
