import { decodeJwtPayload } from "./config";
import { friendlyAuthError } from "./friendly";

export const MIN_PASSWORD = 8;

/** Where a password is changed while signed in (components/auth/PasswordCard.tsx). */
export const PASSWORD_PATH = "/app/profile#password";

/** Noted on the account when a password is chosen from an emailed link: Supabase goes on listing a Google account as Google alone. Only wording depends on it. */
export const PASSWORD_SET = "password_set";

/**
 * Whether the account signs in with a password, from that note and the sign-in methods Supabase lists for it. False only
 * when the list is there and has no email in it (Google alone). An account made with an emailed link reads true, though its owner never
 * chose a password: that is why the form also offers a link by email.
 */
export function hasPassword(user: { app_metadata?: { providers?: unknown }; user_metadata?: Record<string, unknown> } | null | undefined): boolean {
  if (user?.user_metadata?.[PASSWORD_SET] === true) return true;
  const providers = user?.app_metadata?.providers;
  return !Array.isArray(providers) || !providers.length || providers.includes("email");
}

/** True when this session began with a link from the member's inbox: only then may a new password be set without the current one. */
export function startedFromEmail(accessToken: string): boolean {
  const amr = decodeJwtPayload(accessToken)?.amr;
  return Array.isArray(amr) && amr.some((a: { method?: unknown } | null) => a?.method === "recovery" || a?.method === "otp" || a?.method === "magiclink");
}

/** Why a password couldn't be changed, in plain words. */
export function passwordError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials") || m.includes("current password")) return "That's not your current password. Try again, or ask for a link by email.";
  if (/same password|different from the old/.test(m)) return "Choose a password that's different from your current one.";
  if (m.includes("session")) return "Your sign-in has expired. Sign in again, then change your password.";
  return message ? friendlyAuthError(message) : "We couldn't change your password. Try again in a moment.";
}
