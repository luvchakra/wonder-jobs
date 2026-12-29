import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, COOKIE_MAX_AGE, USER_COOKIE, authConfigured, chunkNames, splitChunks, toBase64Url, type StoredSession } from "@/lib/auth/config";
import { safeNextPath } from "@/lib/safeRedirect";
import { isCrossSiteMutation } from "@/lib/csrf";
import { clientAddress, watchActivity } from "@/server/activityWatch";
import { isExpired, readStoredSession, refreshStoredSession, verifyAccessToken } from "@/server/session";

/**
 * Route guard. Product routes need a signed-in user; auth pages send signed-in users to the app. Expired sessions are
 * refreshed here so a returning user never sees a sign-in page for a token
 * that merely aged out. The verified user id is mirrored into a JS-readable
 * cookie so the client can namespace its local state before any request.
 */
// The help center is for signed-in accounts too (WJ-309); app/help/page.tsx checks the session again.
const PROTECTED = [/^\/app(\/|$)/, /^\/onboarding(\/|$)/, /^\/start(\/|$)/, /^\/help(\/|$)/, /^\/receipt(\/|$)/];
const AUTH_PAGES = [/^\/sign-in(\/|$)/, /^\/sign-up(\/|$)/, /^\/forgot-password(\/|$)/];

function writeSessionCookies(res: NextResponse, req: NextRequest, session: StoredSession) {
  const secure = process.env.NODE_ENV === "production";
  // Only expire chunks that exist: every Set-Cookie costs header space at the edge.
  for (const n of chunkNames(AUTH_COOKIE)) if (req.cookies.has(n)) res.cookies.delete(n);
  const chunks = splitChunks(toBase64Url(JSON.stringify(session)));
  if (chunks.length === 1) res.cookies.set(AUTH_COOKIE, chunks[0], { path: "/", maxAge: COOKIE_MAX_AGE, sameSite: "lax", secure });
  else chunks.forEach((c, i) => res.cookies.set(`${AUTH_COOKIE}.${i}`, c, { path: "/", maxAge: COOKIE_MAX_AGE, sameSite: "lax", secure }));
}

function clearSessionCookies(res: NextResponse, req: NextRequest) {
  for (const n of chunkNames(AUTH_COOKIE)) if (req.cookies.has(n)) res.cookies.delete(n);
  if (req.cookies.has(USER_COOKIE)) res.cookies.delete(USER_COOKIE);
}

export async function proxy(req: NextRequest) {
  // Log-only scraping evidence; never changes the response. Of the API it sees only what the matcher below lets through (writes).
  watchActivity(clientAddress(req.headers), req.nextUrl.pathname);
  if (req.nextUrl.pathname.startsWith("/api/")) {
    // API routes authenticate themselves; the proxy only refuses cross-site mutations (CSRF).
    if (isCrossSiteMutation(req.method, req.headers, req.nextUrl.host)) return NextResponse.json({ error: "Cross-site request refused" }, { status: 403 });
    return NextResponse.next();
  }
  if (!authConfigured()) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const isProtected = PROTECTED.some((r) => r.test(pathname));
  const isAuthPage = AUTH_PAGES.some((r) => r.test(pathname));

  let stored = readStoredSession((n) => req.cookies.get(n)?.value);
  let refreshed: StoredSession | null = null;
  if (stored && isExpired(stored)) {
    refreshed = await refreshStoredSession(stored);
    stored = refreshed;
  }
  const user = stored ? await verifyAccessToken(stored.access_token) : null;

  if (user) {
    const res = isAuthPage ? NextResponse.redirect(new URL(safeNextPath(req.nextUrl.searchParams.get("next"), "/app"), req.url)) : NextResponse.next();
    if (refreshed) writeSessionCookies(res, req, refreshed);
    if (req.cookies.get(USER_COOKIE)?.value !== user.userId) res.cookies.set(USER_COOKIE, user.userId, { path: "/", maxAge: COOKIE_MAX_AGE, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
    return res;
  }

  if (isProtected) {
    const to = new URL("/sign-in", req.url);
    to.searchParams.set("next", pathname + search);
    const res = NextResponse.redirect(to);
    clearSessionCookies(res, req);
    return res;
  }
  const res = NextResponse.next();
  clearSessionCookies(res, req);
  return res;
}

export const config = {
  // /platform is matched only so an admin's session is refreshed there; it isn't in PROTECTED, because
  // the admin portal answers 404 to anyone who isn't an admin rather than revealing a sign-in page.
  // /p/<name> (a portfolio) is public; it is matched so a signed-in viewer whose token aged out is still recognised.
  // /s/skillup/<video> is public too, and matched only for a browser that was signed in, for the same reason.
  // /api is matched only for the CSRF check above, and only for a request it could refuse: one with an `Origin`, or that
  // the browser calls cross-site, and without `Authorization` (lib/csrf.ts; proxy.api.test.ts holds the two together).
  // The proxy is a server of its own, so running it on every read started two for one answer (WJ-1749). Each API route
  // checks its own session, secret or signature; none relies on the proxy for that.
  // Not /api/company-logo or /api/img: read-only, CDN-cached images loaded many times per page (they take GET only, so
  // there's no cross-site mutation to refuse).
  matcher: [
    "/app/:path*", "/onboarding", "/start", "/help", "/help/:path*", "/sign-in", "/sign-up", "/forgot-password", "/platform/:path*", "/p/:slug", "/receipt/:order",
    { source: "/s/skillup/:id", has: [{ type: "cookie", key: "wj_user" }] },
    { source: "/api/((?!company-logo|img).*)", has: [{ type: "header", key: "origin" }], missing: [{ type: "header", key: "authorization" }] },
    { source: "/api/((?!company-logo|img).*)", has: [{ type: "header", key: "sec-fetch-site", value: "cross-site" }], missing: [{ type: "header", key: "authorization" }] },
  ],
};
