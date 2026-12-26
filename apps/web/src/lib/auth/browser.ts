"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { firstPage } from "@/lib/memberSource";
import { AUTH_COOKIE, COOKIE_MAX_AGE, USER_COOKIE, chunkNames, fromBase64Url, joinChunks, splitChunks, supabaseAuthEnv, toBase64Url } from "./config";

function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const prefix = `${name}=`;
  for (const part of document.cookie.split("; ")) {
    if (part.startsWith(prefix)) return decodeURIComponent(part.slice(prefix.length));
  }
  return undefined;
}

function writeCookie(name: string, value: string, maxAge = COOKIE_MAX_AGE) {
  if (typeof document === "undefined") return;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

function deleteCookie(name: string) {
  writeCookie(name, "", 0);
}

/**
 * Cookie-backed storage for the Supabase auth client: the session (and the
 * PKCE verifier) live in cookies so the proxy and API routes can read them.
 */
const cookieStorage = {
  getItem: (key: string) => {
    const raw = joinChunks(readCookie, key);
    if (raw === null || key !== AUTH_COOKIE || raw.startsWith("{")) return raw;
    try {
      return fromBase64Url(raw);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    for (const n of chunkNames(key)) if (readCookie(n) !== undefined) deleteCookie(n);
    const chunks = splitChunks(key === AUTH_COOKIE ? toBase64Url(value) : value);
    if (chunks.length === 1) writeCookie(key, chunks[0]);
    else chunks.forEach((c, i) => writeCookie(`${key}.${i}`, c));
  },
  removeItem: (key: string) => {
    for (const n of chunkNames(key)) if (readCookie(n) !== undefined) deleteCookie(n);
  },
};

/** Requests that send an email or try a password: they go through WonderWorks's own server, which limits them (server/signInGate.ts). */
const GATED: Record<string, string> = { "/auth/v1/signup": "signup", "/auth/v1/otp": "otp", "/auth/v1/recover": "recover", "/auth/v1/token": "password" };

/** Where one of the auth client's requests goes instead, or null when it goes to Supabase as it is. */
export function gatedPath(url: string, method: string | undefined): string | null {
  if ((method ?? "GET").toUpperCase() !== "POST") return null;
  const u = new URL(url);
  const what = GATED[u.pathname];
  // The same address also refreshes a session and completes an emailed link: those stay direct.
  if (!what || (what === "password" && u.searchParams.get("grant_type") !== "password")) return null;
  const to = u.searchParams.get("redirect_to");
  return `/api/sign-in?do=${what}${to ? `&redirect_to=${encodeURIComponent(to)}` : ""}`;
}

/** A request that can make an account also carries where the visit began: the emailed link may open in another tab or on a phone. */
function withFirstPage(gated: string, body: BodyInit | null | undefined) {
  if (typeof body !== "string" || !/[?]do=(signup|otp)\b/.test(gated)) return body;
  try {
    const from = firstPage();
    return from ? JSON.stringify({ ...(JSON.parse(body) as object), came_from: from }) : body;
  } catch {
    return body;
  }
}

const authFetch: typeof fetch = (input, init) => {
  const gated = typeof input === "string" ? gatedPath(input, init?.method) : null;
  if (!gated) return fetch(input, init);
  return fetch(gated, { method: "POST", headers: { "content-type": "application/json" }, body: withFirstPage(gated, init?.body), signal: init?.signal, cache: "no-store" });
};

let client: SupabaseClient | null | undefined;

/** Browser auth client (singleton). Null when Supabase Auth isn't configured. */
export function getSupabaseBrowser(): SupabaseClient | null {
  if (client !== undefined) return client;
  const env = supabaseAuthEnv();
  client = env
    ? createClient(env.url, env.key, {
        auth: { storageKey: AUTH_COOKIE, storage: cookieStorage, flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
        global: { fetch: authFetch },
      })
    : null;
  return client;
}

/** Mirror the signed-in user id into the cookie the client namespaces local state by. */
export function rememberUser(userId: string | null) {
  if (userId) {
    writeCookie(USER_COOKIE, userId);
  } else {
    deleteCookie(USER_COOKIE);
  }
}

export function readUserCookie() {
  return readCookie(USER_COOKIE) ?? null;
}

/** Removes every local key namespaced to one of these accounts (`<userId>:…`), and nothing else. */
export function forgetLocalCopy(storage: Pick<Storage, "key" | "removeItem" | "length">, userIds: string[]) {
  const prefixes = userIds.map((id) => `${id}:`);
  for (let i = storage.length - 1; i >= 0; i--) {
    const k = storage.key(i);
    if (k && prefixes.some((p) => k.startsWith(p))) storage.removeItem(k);
  }
}

/** How long sign-out waits for the Auth service to end the session. */
export const SIGN_OUT_WAIT_MS = 5_000;

/** Sign out everywhere: revoke the refresh token, drop cookies, forget this user's local copy. */
export async function signOutEverywhere(userId: string | null) {
  // The account whose local copy goes: the one the caller knows, and the one this browser's keys are namespaced by
  // (the user cookie, read before it's dropped below). Right after sign-in the app may not know its user yet (WJ-1035).
  const owners = [...new Set([userId, readUserCookie()].filter((x): x is string => !!x))];
  const sb = getSupabaseBrowser();
  try {
    // An Auth service that doesn't answer can't keep the browser signed in: go on without it after a few seconds.
    await Promise.race([sb?.auth.signOut({ scope: "global" }), new Promise((done) => setTimeout(done, SIGN_OUT_WAIT_MS))]);
  } catch {
    /* the server-side clear below still logs the browser out */
  }
  cookieStorage.removeItem(AUTH_COOKIE);
  cookieStorage.removeItem(`${AUTH_COOKIE}-code-verifier`);
  rememberUser(null);
  if (owners.length && typeof localStorage !== "undefined") {
    try {
      forgetLocalCopy(localStorage, owners);
    } catch {
      /* ignore */
    }
  }
  try {
    await fetch("/auth/sign-out", { method: "POST" });
  } catch {
    /* ignore */
  }
}

let providerSettings: Promise<Record<string, boolean> | null> | undefined;
/**
 * Whether an OAuth provider is switched on for this Supabase project, from Auth's public settings
 * endpoint. `null` when it can't be determined (network, misconfiguration) — callers then proceed and
 * let Supabase answer, rather than blocking a provider that may well be on.
 */
export async function oauthProviderEnabled(provider: "google"): Promise<boolean | null> {
  const env = supabaseAuthEnv();
  if (!env) return null;
  providerSettings ??= fetch(`${env.url}/auth/v1/settings`, { headers: { apikey: env.key }, cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<{ external?: Record<string, boolean> }>) : null))
    .then((d) => d?.external ?? null)
    .catch(() => null);
  const ext = await providerSettings;
  return ext ? ext[provider] === true : null;
}
