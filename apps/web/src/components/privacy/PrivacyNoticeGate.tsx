"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { Fold } from "@/components/common/Fold";
import { ADULT_AGE, MINIMUM_AGE, PRIVACY_NOTICE_VERSION } from "@/content/privacy";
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
 * Asks a signed-in member to accept the privacy notice in force (and confirm their age: 18 or older, or 16–17 with a
 * parent or guardian's agreement) whenever there is no record of them accepting this version: new accounts, Google
 * sign-ins and existing accounts after a material notice change alike. The server decides: until the acceptance is in
 * `consent_records`, every member route refuses (`requireSession`), so there is no way past this but accepting.
 * Someone who won't can still download or delete their data, or sign out. A suspended account sees why instead
 * (`Suspended`), with the same ways out.
 */
export function PrivacyNoticeGate() {
  const [needed, setNeeded] = useState(false);
  const [age, setAge] = useState<"adult" | "guardian" | null>(null);
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suspended, setSuspended] = useState<SuspendedNotice | null>(null);

  useEffect(() => {
    // Read from the browser, not the auth store: that is filled only once the stores load, which waits for this answer.
    if (getClientMode().mode !== "user") return;
    let alive = true;
    const check = () =>
      fetch("/api/privacy/consent", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ current: boolean; noticeVersion: string; suspended?: SuspendedNotice }>) : null))
        .then((d) => {
          if (!alive || !d) return;
          if (d.suspended) return setSuspended(d.suspended);
          if (d.current) return;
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
      // Everything the page asked for was refused until now, so it starts again.
      window.location.reload();
    } catch (e) {
      setError((e instanceof Error && e.message) || "Your acceptance couldn't be saved. Try again in a minute.");
      setBusy(false);
    }
  };

  if (suspended) return <Suspended notice={suspended} />;
  if (!needed) return null;
  return (
    <Modal
      open
      dismissible={false}
      onClose={() => {}}
      title="Before you continue"
      description={`Our privacy notice (version ${PRIVACY_NOTICE_VERSION}) explains what WonderWorks stores, why, who processes it, how long it's kept, and your rights to access, correct, export and erase it.`}
      footer={
        <>
          <Button variant="ghost" onClick={signOut}>
            Sign out
          </Button>
          <Button loading={busy} disabled={!age || !read} onClick={accept}>
            {error ? "Try again" : "Accept and continue"}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-[14px] text-ink-2">
        <label className="flex items-start gap-2.5">
          <input type="checkbox" className="mt-1 size-4 accent-brand-600" checked={read} onChange={(e) => setRead(e.target.checked)} />
          <span>
            I&apos;ve read the{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-brand-700 underline">
              privacy notice
            </Link>{" "}
            and agree to WonderWorks processing my data as it describes.
          </span>
        </label>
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
