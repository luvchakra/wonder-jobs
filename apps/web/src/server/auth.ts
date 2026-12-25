import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authConfigured } from "@/lib/auth/config";
import { NOTICE_REQUIRED_STATUS } from "@/domain/privacy/notice";
import { SUSPENDED_STATUS } from "@/domain/privacy/suspended";
import { routeFailed } from "./platform/crash";
import { noticeAccepted } from "./privacy/records";
import { readStoredSession, verifyAccessToken } from "./session";
import { suspensionOf } from "./suspensions";

/**
 * Session lookup for API routes. With Supabase Auth configured the tenant is
 * the verified Supabase user; without it (local development, tests) a
 * browser is identified by an httpOnly cookie so the app still works
 * end to end. Everything downstream only needs `tenantId`.
 */
export interface Session {
  userId: string;
  tenantId: string;
  email?: string;
  name?: string;
}

export class AuthRequiredError extends Error {
  constructor() {
    super("Sign in required");
    this.name = "AuthRequiredError";
  }
}

const LEGACY_COOKIE = "wj_uid";

async function legacySession(): Promise<Session> {
  const jar = await cookies();
  let uid = jar.get(LEGACY_COOKIE)?.value;
  if (!uid || !/^[a-z0-9_-]{8,64}$/i.test(uid)) {
    uid = `u_${crypto.randomUUID().replace(/-/g, "")}`;
    try {
      jar.set(LEGACY_COOKIE, uid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
    } catch {
      /* cookies() is read-only in some contexts; the id is still valid for this request */
    }
  }
  return { userId: uid, tenantId: uid, ...legacyTestEmail(jar.get(LEGACY_EMAIL_COOKIE)?.value) };
}

/**
 * Local E2E only: a no-auth browser may name an email in a cookie, so the multi-account hiring journey
 * (invitations are accepted by email) runs on a local build without Supabase. Needs WJ_E2E_LEGACY_EMAIL=1,
 * which only the Playwright web server sets, and is never read when real sign-in is configured.
 */
const LEGACY_EMAIL_COOKIE = "wj_e2e_email";
export function legacyTestEmail(raw: string | undefined, env: Record<string, string | undefined> = process.env): { email?: string } {
  if (env.WJ_E2E_LEGACY_EMAIL !== "1" || !raw) return {};
  const email = decodeURIComponent(raw).trim().toLowerCase();
  return /^wj-e2e-[a-z0-9-]+@example\.com$/.test(email) ? { email } : {};
}

/** The current session, or throws `AuthRequiredError` when nobody is signed in. */
export async function getSession(): Promise<Session> {
  if (!authConfigured()) return legacySession();
  const jar = await cookies();
  const stored = readStoredSession((n) => jar.get(n)?.value);
  if (!stored) throw new AuthRequiredError();
  const user = await verifyAccessToken(stored.access_token);
  if (!user) throw new AuthRequiredError();
  return { userId: user.userId, tenantId: user.userId, email: user.email, name: user.name };
}

export const NOTICE_REQUIRED_MESSAGE = "Read and accept the privacy notice to continue. Reload WonderWorks to see it.";

export const SUSPENDED_MESSAGE = "This account is suspended. Reload WonderWorks to see why.";

/**
 * Whether the account may use the product: "suspended" while a platform admin has stopped it, "accepted" once it has
 * accepted the privacy notice in force, "required" until then, "unknown" when either can't be read (nothing runs on a
 * guess). The one check behind every member route.
 */
export async function noticeState(tenantId: string, email?: string): Promise<"accepted" | "required" | "suspended" | "unknown"> {
  try {
    const [suspended, accepted] = await Promise.all([suspensionOf(tenantId, email), noticeAccepted(tenantId)]);
    return suspended ? "suspended" : accepted ? "accepted" : "required";
  } catch (e) {
    routeFailed("account check failed", e);
    return "unknown";
  }
}

/**
 * Route helper: the session, or a response to return as is: 401 signed out, 423 while the account is suspended,
 * 428 until the member has accepted the privacy notice in force, 503 when that can't be checked. `beforeNotice` is only
 * for what someone must be able to do suspended or without accepting: answer the notice, take or delete their data, stop paying (`noticeRoutes.test.ts` lists them).
 */
export async function requireSession(opts: { beforeNotice?: true } = {}): Promise<Session | NextResponse> {
  const headers = { "cache-control": "no-store" };
  let session: Session;
  try {
    session = await getSession();
  } catch (e) {
    if (e instanceof AuthRequiredError) return NextResponse.json({ error: "Sign in required" }, { status: 401, headers });
    throw e;
  }
  if (opts.beforeNotice) return session;
  const notice = await noticeState(session.tenantId, session.email);
  if (notice === "suspended") return NextResponse.json({ error: SUSPENDED_MESSAGE, code: "suspended" }, { status: SUSPENDED_STATUS, headers });
  if (notice === "required") return NextResponse.json({ error: NOTICE_REQUIRED_MESSAGE, code: "privacy_notice" }, { status: NOTICE_REQUIRED_STATUS, headers });
  if (notice === "unknown") return NextResponse.json({ error: "We couldn't check your account just now. Try again in a minute." }, { status: 503, headers });
  return session;
}
