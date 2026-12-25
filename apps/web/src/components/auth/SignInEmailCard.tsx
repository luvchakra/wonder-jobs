"use client";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Mail } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { Field, Input } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { getSupabaseBrowser } from "@/lib/auth/browser";
import { EMAIL_CHANGED_PATH, emailChangeError } from "@/lib/auth/emailChange";
import { useAuthStore } from "@/store/auth";

/**
 * Account → Sign-in email (WJ-1371). Supabase Auth emails a link to the current address and one to the new address, and
 * the address changes only once both are opened: neither someone at an unlocked computer nor a typo can take an account away.
 */
export function SignInEmailCard() {
  const mode = useAuthStore((s) => s.mode);
  const email = useAuthStore((s) => s.email);
  const changed = useSearchParams().get("email") === "changed";
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const sb = getSupabaseBrowser();
  if (mode !== "user" || !email || !sb) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = to.trim().toLowerCase();
    if (next === email.toLowerCase()) return setError("That's already your sign-in email.");
    setBusy(true);
    setError(null);
    try {
      const { error: err } = await sb.auth.updateUser({ email: next }, { emailRedirectTo: `${location.origin}/auth/callback?flow=email&next=${encodeURIComponent(EMAIL_CHANGED_PATH)}` });
      if (err) throw err;
      setSentTo(next);
    } catch (err) {
      setError(emailChangeError(err instanceof Error ? err.message : ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card id="sign-in-email" className="mt-4 scroll-mt-20">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Mail className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">Sign-in email</p>
          <p className="truncate text-[13px] text-ink-2">{email}</p>
          {changed && (
            <p role="status" className="text-[13px] text-ink-3">
              Changed. Use this address to sign in from now on.
            </p>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          aria-label="Change sign-in email"
          onClick={() => {
            setTo("");
            setError(null);
            setSentTo(null);
            setOpen(true);
          }}
        >
          Change
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => (busy ? undefined : setOpen(false))}
        title={sentTo ? "Open both links" : "Change your sign-in email"}
        size="sm"
        footer={
          sentTo ? (
            <Button onClick={() => setOpen(false)}>Done</Button>
          ) : (
            <Button type="submit" form="change-email" loading={busy} disabled={busy || !to.trim()}>
              Send links
            </Button>
          )
        }
      >
        {sentTo ? (
          <p role="status" className="text-[13.5px] text-ink-2">
            We sent one link to <span className="font-medium text-ink">{email}</span> and one to <span className="font-medium text-ink">{sentTo}</span>. Open both within an hour, in this browser. Until then, nothing changes.
          </p>
        ) : (
          <form id="change-email" onSubmit={submit} className="space-y-3">
            <Field label="New email" htmlFor="new-email" required>
              <Input id="new-email" type="email" inputMode="email" autoComplete="email" value={to} onChange={(e) => setTo(e.target.value)} maxLength={254} required />
            </Field>
            <p className="text-[13px] text-ink-3">We&apos;ll send a link to both your current and new address. Your email changes once you open both.</p>
            {error && (
              <p role="alert" className="text-[13px] text-danger-600">
                {error}
              </p>
            )}
          </form>
        )}
      </Modal>
    </Card>
  );
}
