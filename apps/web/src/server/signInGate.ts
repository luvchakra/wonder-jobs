/**
 * The one way to ask for a sign-in email or sign in with a password (WJ-1370).
 *
 * Supabase Auth's own address is public, so anyone could ask it for emails without opening WonderWorks, and use up the
 * hourly allowance members need to sign in. Its CAPTCHA switch is therefore on with a secret nobody holds: it refuses
 * every sign-up, emailed link, password reset and password sign-in, except from a caller with the service key. That
 * caller is this file. The browser's auth client sends those four requests here (`lib/auth/browser.ts`); each is
 * rebuilt from the fields it may carry, counted, and passed on. Google sign-in, refreshing a session and opening an
 * emailed link don't go through here.
 *
 * Emails are counted in the database (migration 0068), so the limits hold across servers: per address, per network,
 * and for addresses with no confirmed account together, which leaves the rest of the allowance to members.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { supabaseAuthEnv } from "@/lib/auth/config";
import { hmacSha256Hex } from "./crypto";
import { routeFailed } from "./platform/crash";
import { rateLimit } from "./rateLimit";
import { getSupabaseAdmin } from "./supabase";

/** Emails an hour; `newcomerDay` a day. Supabase's own ceiling for the project (60 an hour) stays above `newcomerHour`. */
export const EMAIL_LIMITS = { addressHour: 5, networkHour: 10, newcomerHour: 30, newcomerDay: 150 };

const email = z.string().trim().min(3).max(254).email();
const pkce = { code_challenge: z.string().max(200).nullish(), code_challenge_method: z.string().max(10).nullish() };
const data = z.object({ full_name: z.string().max(120).optional() }).nullish();
const password = z.string().min(1).max(200);

/** What each request may carry. Anything else (a phone number, a role, other metadata) is dropped: this is sent with the service key. */
const REQUESTS = {
  signup: z.object({ email, password, data, ...pkce }),
  otp: z.object({ email, data, create_user: z.boolean().optional(), ...pkce }),
  recover: z.object({ email, ...pkce }),
  password: z.object({ email, password }),
};
export type SignInRequest = keyof typeof REQUESTS;
const PATHS: Record<SignInRequest, string> = { signup: "signup", otp: "otp", recover: "recover", password: "token" };

export interface GateAnswer {
  status: number;
  body: unknown;
}
/** In Supabase Auth's own shape, so the browser's client reads it like any other answer. */
const refuse = (status: number, code: string, msg: string): GateAnswer => ({ status, body: { code, error_code: code, msg } });

const REFUSED = {
  address: "We've already sent several emails to this address. Check your inbox and spam folder, or ask again in an hour.",
  network: "Several sign-in emails were asked for from your network. Try again in an hour, or use Google.",
  newcomers: "We can't send more sign-up emails right now. Sign up with Google, or try again later.",
} as const;

/** An IPv6 home or phone holds a whole /64, so that is what counts as one network. */
export function networkOf(address: string): string {
  if (!address.includes(":") || address.includes(".")) return address;
  const [head, tail] = address.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** Never the address or network itself: a keyed hash, useless without the server's secret. */
function hashed(value: string): string {
  const secret = process.env.SECRET_ENCRYPTION_KEY;
  return secret ? hmacSha256Hex(secret, `sign-in-email:${value}`) : createHash("sha256").update(value).digest("hex");
}

async function mayEmail(kind: SignInRequest, to: string, address: string): Promise<GateAnswer | null> {
  const network = networkOf(address);
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: answer, error } = await sb.rpc("sign_in_email_check", {
      p_kind: kind,
      p_email: to,
      p_address: hashed(to),
      p_network: hashed(network),
      p_address_hour: EMAIL_LIMITS.addressHour,
      p_network_hour: EMAIL_LIMITS.networkHour,
      p_newcomer_hour: EMAIL_LIMITS.newcomerHour,
      p_newcomer_day: EMAIL_LIMITS.newcomerDay,
    });
    if (!error && answer === "ok") return null;
    if (!error && typeof answer === "string" && answer in REFUSED) {
      console.warn(`[sign-in] email refused: ${answer}`);
      return refuse(429, "over_email_send_rate_limit", REFUSED[answer as keyof typeof REFUSED]);
    }
    // Counting failed: nobody is locked out for it. This server's own count, below, holds meanwhile.
    routeFailed("sign-in email check failed", error ?? new Error("unexpected answer"));
  }
  const perHour = (key: string, n: number) => rateLimit(key, { capacity: n, refillPerSec: n / 3600 }).ok;
  if (!perHour(`sign-in-email:${hashed(to)}`, EMAIL_LIMITS.addressHour)) return refuse(429, "over_email_send_rate_limit", REFUSED.address);
  if (!perHour(`sign-in-network:${network}`, EMAIL_LIMITS.networkHour)) return refuse(429, "over_email_send_rate_limit", REFUSED.network);
  return null;
}

const timedOutOnEmail = (body: unknown) => /^hook_timeout/.test(String((body as { error_code?: unknown } | null)?.error_code ?? ""));

/** Checks one request and passes it to Supabase Auth. `address` is the caller's, as the edge saw it. */
export async function signInGate(kind: unknown, raw: unknown, redirectTo: string | null, address: string): Promise<GateAnswer> {
  const env = supabaseAuthEnv();
  if (!env) return refuse(503, "not_configured", "Sign-in isn't configured on this deployment yet.");
  if (typeof kind !== "string" || !Object.hasOwn(REQUESTS, kind)) return refuse(404, "not_found", "Not found");
  const what = kind as SignInRequest;
  const parsed = REQUESTS[what].safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return refuse(400, "validation_failed", field === "email" ? "That doesn't look like an email address. Check it and try again." : field === "password" ? "Check your password and try again." : "Check what you entered and try again.");
  }
  if (what === "password") {
    if (!rateLimit(`sign-in-password:${networkOf(address)}`, { capacity: 40, refillPerSec: 0.2 }).ok) return refuse(429, "over_request_rate_limit", "Too many attempts. Give it a minute and try again.");
  } else {
    const refused = await mayEmail(what, parsed.data.email.toLowerCase(), address);
    if (refused) return refused;
  }

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? env.key;
  const url = new URL(`${env.url}/auth/v1/${PATHS[what]}`);
  if (what === "password") url.searchParams.set("grant_type", "password");
  // Supabase Auth itself refuses to send anyone to an address that isn't on its list.
  else if (redirectTo) url.searchParams.set("redirect_to", redirectTo.slice(0, 2048));
  const ask = async (): Promise<GateAnswer> => {
    const res = await fetch(url, {
      method: "POST",
      // Sb-Forwarded-For: Supabase's own per-address limits count the person, not this server.
      headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${key}`, ...(address !== "unknown" ? { "sb-forwarded-for": address } : {}) },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  try {
    const first = await ask();
    // Supabase Auth waits five seconds for our email page (/api/auth-email), which can take longer to start after a
    // release. It undoes the request then, so asking once more is safe, and by now the page is awake.
    return timedOutOnEmail(first.body) ? await ask() : first;
  } catch (e) {
    routeFailed("sign-in request failed", e);
    return refuse(503, "unavailable", "Sign-in didn't answer. Try again in a moment.");
  }
}
