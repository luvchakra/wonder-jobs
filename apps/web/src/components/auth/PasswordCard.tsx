"use client";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { getSupabaseBrowser } from "@/lib/auth/browser";
import { emailChangeError } from "@/lib/auth/emailChange";
import { MIN_PASSWORD, hasPassword, passwordError } from "@/lib/auth/password";
import { useAuthStore } from "@/store/auth";
import { PasswordInput } from "./PasswordInput";

type Step = "form" | "link" | "sent" | "done";
const TITLES: Record<Step, string> = { form: "Change your password", link: "Choose a password by email", sent: "Check your inbox", done: "Password changed" };

/**
 * Account → Password (WJ-1540). The current password is asked for first. It is checked by signing in with it, through the
 * same limited route as the sign-in page: Supabase's own check lets any session that began with an emailed link skip it.
 * Someone without a password (Google alone) or who forgot it gets the reset link by email instead.
 */
export function PasswordCard() {
  const mode = useAuthStore((s) => s.mode);
  const email = useAuthStore((s) => s.email);
  const [has, setHas] = useState(true);
  const [step, setStep] = useState<Step | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sb = getSupabaseBrowser();

  // Reads the session this browser already holds; nothing is fetched.
  useEffect(() => {
    let alive = true;
    void sb?.auth.getSession().then(({ data }) => {
      if (alive && data.session) setHas(hasPassword(data.session.user));
    });
    return () => {
      alive = false;
    };
  }, [sb]);

  if (mode !== "user" || !email || !sb) return null;

  const show = (to: Step | null) => {
    setCurrent("");
    setNext("");
    setError(null);
    setStep(to);
  };

  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (next === current) return setError(passwordError("same password"));
    setBusy(true);
    setError(null);
    try {
      const checked = await sb.auth.signInWithPassword({ email, password: current });
      if (checked.error) throw checked.error;
      const changed = await sb.auth.updateUser({ password: next, current_password: current });
      if (changed.error) throw changed.error;
      show("done");
    } catch (err) {
      setError(passwordError(err instanceof Error ? err.message : ""));
    } finally {
      setBusy(false);
    }
  };

  const sendLink = async () => {
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}` });
      if (err) throw err;
      show("sent");
    } catch (err) {
      setError(emailChangeError(err instanceof Error ? err.message : ""));
    } finally {
      setBusy(false);
    }
  };

  const alert = error && (
    <p role="alert" className="text-[13px] text-danger-600">
      {error}
    </p>
  );

  return (
    <Card id="password" className="mt-4 scroll-mt-20">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <KeyRound className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">Password</p>
          {!has && <p className="text-[13px] text-ink-2">None yet. You sign in with Google.</p>}
        </div>
        <Button size="sm" variant="outline" aria-label={has ? "Change password" : "Add a password"} onClick={() => show(has ? "form" : "link")}>
          {has ? "Change" : "Add"}
        </Button>
      </div>
      <Modal
        open={step !== null}
        onClose={() => (busy ? undefined : show(null))}
        title={TITLES[step ?? "form"]}
        size="sm"
        footer={
          step === "form" ? (
            <Button type="submit" form="change-password" loading={busy} disabled={busy || !current || !next}>
              Change password
            </Button>
          ) : step === "link" ? (
            <Button onClick={sendLink} loading={busy} disabled={busy}>
              Email me a link
            </Button>
          ) : (
            <Button onClick={() => show(null)}>Done</Button>
          )
        }
      >
        {step === "form" && (
          <form id="change-password" onSubmit={change} className="space-y-3" noValidate>
            {/* So a password manager updates the right account. */}
            <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
            <Field label="Current password" htmlFor="current-password" required>
              <PasswordInput id="current-password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} maxLength={200} required />
            </Field>
            <Field label="New password" htmlFor="next-password" required hint={`At least ${MIN_PASSWORD} characters. Your other devices will be signed out.`}>
              <PasswordInput id="next-password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} minLength={MIN_PASSWORD} maxLength={200} required />
            </Field>
            {alert}
            <button type="button" disabled={busy} onClick={() => show("link")} className="text-[13px] font-semibold text-brand-600 hover:underline">
              Forgot it, or never set one?
            </button>
          </form>
        )}
        {step === "link" && (
          <div className="space-y-3">
            <p className="text-[13.5px] text-ink-2">
              We&apos;ll send a link to <span className="font-medium text-ink">{email}</span> to choose a new password.{!has && " You can still sign in with Google."}
            </p>
            {alert}
          </div>
        )}
        {step === "sent" && (
          <p role="status" className="text-[13.5px] text-ink-2">
            We sent a link to <span className="font-medium text-ink">{email}</span>. Open it within an hour, in this browser.
          </p>
        )}
        {step === "done" && (
          <p role="status" className="text-[13.5px] text-ink-2">
            Use your new password from now on. Your other devices will be signed out within an hour.
          </p>
        )}
      </Modal>
    </Card>
  );
}
