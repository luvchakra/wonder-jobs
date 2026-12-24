import { friendlyAuthError } from "./friendly";

/** Where the last of the two links ends (components/auth/SignInEmailCard.tsx). */
export const EMAIL_CHANGED_PATH = "/app/profile?email=changed";

/** Why a change of sign-in email couldn't start, in plain words. */
export function emailChangeError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("already been registered") || m.includes("already registered")) return "Another WonderWorks account uses that email. Use a different one.";
  if (m.includes("for security purposes") || m.includes("rate limit")) return "We just sent emails for this. Wait a few minutes and try again.";
  if (m.includes("invalid") && m.includes("email")) return "That doesn't look like an address we can send to. Check it and try again.";
  if (m.includes("session")) return "Your sign-in has expired. Sign in again, then change your email.";
  return message ? friendlyAuthError(message) : "We couldn't send the links. Try again in a moment.";
}

/** What an emailed change link says when it doesn't end signed in, or null when it did its job and the page can go on. */
export function emailChangeNotice(q: { code: string | null; error: string | null }): { title: string; message: string } | null {
  if (q.error) return { title: "Your sign-in email hasn't changed", message: "This link is no longer valid. Ask for new links from your account." };
  // Supabase Auth's answer to the first of the two links: accepted, no code yet.
  if (!q.code) return { title: "One more link to open", message: "This address is confirmed. Now open the link we sent to your other address. Your sign-in email changes once both are opened." };
  return null;
}
