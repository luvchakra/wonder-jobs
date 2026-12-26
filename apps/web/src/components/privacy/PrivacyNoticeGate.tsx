"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { sendFirstPage } from "@/lib/memberSource";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { Fold } from "@/components/common/Fold";
import { ADULT_AGE, MINIMUM_AGE, PRIVACY_NOTICE_CHANGE, PRIVACY_NOTICE_VERSION } from "@/content/privacy";
import { signOutEverywhere } from "@/lib/auth/browser";
import { getClientMode } from "@/lib/mode";
import { onNoticeRequired } from "@/lib/privacyNotice";
import type { SuspendedNotice } from "@/domain/privacy/suspended";
import { formatDate } from "@/lib/format";

const YourDataActions = dynamic(() => import("./YourDataActions").then((m) => m.YourDataActions), { ssr: false });

async function signOut() {
  const m = getClientMode();
  await signOutEverywhere(m.mode === "user" ? m.userId : null);
  // Full reload on purpose, as in Profile → Sign out: drop every in-memory store.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/";
}

/** The account is suspended (Admin → Moderation): since when, why, and what they can still do. */
function Suspended({ notice }: { notice: SuspendedNotice }) {
  return (
    <Modal open dismissible={false} onClose={() => {}} title="Your account is suspended" description={`Our team suspended it on ${formatDate(notice.since)}. Nothing was deleted: other members can't see your profile or posts until it's lifted.`} footer={<Button onClick={signOut}>Sign out</Button>}>
      <div className="space-y-3 text-[14px] text-ink-2">
        <p className="whitespace-pre-wrap break-words">
          <span className="font-medium text-ink">Reason: </span>
          {notice.reason}
        </p>
        <p>
          Think this is a mistake?{" "}
          <Link href="/contact" className="font-medium text-brand-700 underline">
            Write to us
          </Link>
          .
        </p>
        <Fold title="Your data" hint="Download or delete it.">
          <YourDataActions />
        </Fold>
      </div>
    </Modal>
  );
}

const RELOADED_KEY = "wj.notice.reloaded";

/** The notice changed since they agreed: what changed, without stopping them. OK records that they were told. */
function Changed({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const ok = async () => {
    setBusy(true);
    const res = await fetch("/api/privacy/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ noticeVersion: PRIVACY_NOTICE_VERSION, seen: true }) }).catch(() => null);
    setBusy(false);
    // Not saved: the card stays, and says it again next time.
    if (res?.ok) onDone();
  };
  return (
    <section aria-label="Our privacy notice changed" className="fixed inset-x-4 bottom-[calc(var(--wj-mobile-nav-h)+4.5rem)] z-40 rounded-[16px] border border-line bg-surface p-4 shadow-lg md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[28rem] md:-translate-x-1/2">
      <p className="text-[14px] font-semibold text-ink">Our privacy notice changed</p>
      <p className="mt-1 text-[13px] text-ink-2">{PRIVACY_NOTICE_CHANGE}</p>
      <div className="mt-3 flex items-center gap-4">
        <Button size="sm" loading={busy} onClick={ok}>
          OK
        </Button>
        <Link href="/privacy" target="_blank" className="text-[13px] font-medium text-brand-700 underline">
          Read the notice
        </Link>
      </div>
    </section>
  );
}

/** A page from before the notice changed can't accept the new one: load the current page, once per version. */
function reloadForVersion(version: string): boolean {
  try {
    if (sessionStorage.getItem(RELOADED_KEY) === version) return false;
    sessionStorage.setItem(RELOADED_KEY, version);
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/**
 * Asks a member once, when they first sign in, to agree to the privacy notice and say their age (18 or older, or 16–17
 * with a parent or guardian's agreement). When the notice changes later they aren't asked again (owner, 2026-12-26:
 * "reduce the number of acceptance prompts"): a small card says what changed until they close it. The server decides: until the acceptance is in
 * `consent_records`, every member route refuses (`requireSession`), so there is no way past this but accepting.
 * Someone who won't can still download or delete their data, or sign out. A suspended account sees why instead
 * (`Suspended`), with the same ways out.
 */
export function PrivacyNoticeGate() {
  const [needed, setNeeded] = useState(false);
  const [age, setAge] = useState<"adult" | "guardian" | null>(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suspended, setSuspended] = useState<SuspendedNotice | null>(null);

  useEffect(() => {
    // Read from the browser, not the auth store: that is filled only once the stores load, which waits for this answer.
    if (getClientMode().mode !== "user") return;
    let alive = true;
    const check = () =>
      fetch("/api/privacy/consent", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ current: boolean; told?: boolean; noticeVersion: string; suspended?: SuspendedNotice }>) : null))
        .then((d) => {
          if (!alive || !d) return;
          if (d.suspended) return setSuspended(d.suspended);
          if (d.current) return setChanged(d.told === false && d.noticeVersion === PRIVACY_NOTICE_VERSION);
          if (d.noticeVersion !== PRIVACY_NOTICE_VERSION && reloadForVersion(d.noticeVersion)) return;
          setNeeded(true);
        })
        .catch(() => {});
    void check();
    // Refused later on, in a tab that was open when the notice changed or the account was suspended.
    const off = onNoticeRequired((why) => {
      if (!alive) return;
      if (why === "notice") setNeeded(true);
      void check();
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/privacy/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ noticeVersion: PRIVACY_NOTICE_VERSION, accept: true, age }) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error);
      sendFirstPage();
      // Everything the page asked for was refused until now, so it starts again.
      window.location.reload();
    } catch (e) {
      setError((e instanceof Error && e.message) || "Your acceptance couldn't be saved. Try again in a minute.");
      setBusy(false);
    }
  };

  if (suspended) return <Suspended notice={suspended} />;
  if (!needed) return changed ? <Changed onDone={() => setChanged(false)} /> : null;
  return (
    <Modal
      open
      dismissible={false}
      onClose={() => {}}
      title="Before you continue"
      description="Tell us your age and agree once. We won't keep asking."
      footer={
        <>
          <Button variant="ghost" onClick={signOut}>
            Sign out
          </Button>
          <Button loading={busy} disabled={!age} onClick={accept}>
            {error ? "Try again" : "Agree and continue"}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-[14px] text-ink-2">
        <fieldset className="space-y-2">
          <legend className="sr-only">Your age</legend>
          <label className="flex items-start gap-2.5">
            <input type="radio" name="wj-age" className="mt-1 size-4 accent-brand-600" checked={age === "adult"} onChange={() => setAge("adult")} />
            <span>I&apos;m {ADULT_AGE} or older.</span>
          </label>
          <label className="flex items-start gap-2.5">
            <input type="radio" name="wj-age" className="mt-1 size-4 accent-brand-600" checked={age === "guardian"} onChange={() => setAge("guardian")} />
            <span>
              I&apos;m {MINIMUM_AGE} or {ADULT_AGE - 1}, and my parent or guardian agrees to me using WonderWorks.
            </span>
          </label>
        </fieldset>
        <p>
          By pressing Agree and continue, you agree to WonderWorks processing your data as the{" "}
          <Link href="/privacy" target="_blank" className="font-medium text-brand-700 underline">
            privacy notice
          </Link>{" "}
          describes: what we store, why, for how long, and your rights. Other members can find you on the Network and see your name, photo, headline, city and skills; you can change that or leave there.
        </p>
        {error && (
          <p role="alert" className="text-[12.5px] text-danger-600">
            {error}
          </p>
        )}
        <Fold title="Don't agree?" hint="Take or delete your data without accepting.">
          <YourDataActions />
        </Fold>
      </div>
    </Modal>
  );
}
