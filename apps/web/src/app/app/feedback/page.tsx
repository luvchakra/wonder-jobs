"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FEEDBACK_KINDS, FEEDBACK_MAX, FEEDBACK_MIN, FEEDBACK_NAME, feedbackPage, kindLabel, type FeedbackKind, type MyFeedback } from "@/domain/feedback/feedback";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { Button } from "@/components/common/Button";
import { Chip, Textarea } from "@/components/common/Input";
import { PageLoading } from "@/components/common/States";
import { toast } from "@/components/feedback/Toast";
import { relativeTime } from "@/lib/format";

/**
 * Feedback / complaints (owner, 2026-12-23 and 2026-12-29): what it's about, the words, Send; then what the member sent before. The same page
 * in every module, opened from the account menu, which says which page they were on.
 */
export default function FeedbackPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <Feedback />
    </Suspense>
  );
}

function Feedback() {
  const from = feedbackPage(useSearchParams().get("from"));
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<MyFeedback[] | "unavailable" | null>(null);
  // One id per piece of feedback: pressing Send again after a failure is the same piece, never a second one. Changed
  // words or kind make it a new piece, so an edit is never dropped as a repeat of what had already arrived.
  const id = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/feedback", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: { items: MyFeedback[] }) => alive && setSent(d.items))
      .catch(() => alive && setSent("unavailable"));
    return () => {
      alive = false;
    };
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!kind) return setError("Pick what it's about.");
    if (message.trim().length < FEEDBACK_MIN) return setError(`Write at least ${FEEDBACK_MIN} characters, so we can act on it.`);
    setError(null);
    setBusy(true);
    id.current ??= crypto.randomUUID();
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: id.current, kind, message, page: from }) });
      const d = (await r.json().catch(() => null)) as { items?: MyFeedback[]; error?: string } | null;
      if (!r.ok || !d?.items) return setError(d?.error ?? "Couldn't send it. Try again.");
      id.current = null;
      setSent(d.items);
      setMessage("");
      setKind(null);
      toast.success(`${kindLabel(kind)} sent`, "Thank you. It's with the WonderWorks team.");
    } catch {
      setError("Couldn't send it. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={FEEDBACK_NAME} back={from ? { href: from } : undefined} />
      <form onSubmit={send} noValidate className="flex flex-col gap-4">
        <div role="group" aria-label="What it's about" className="flex flex-wrap gap-2">
          {FEEDBACK_KINDS.map((k) => (
            <Chip key={k.id} active={kind === k.id} onClick={() => ((id.current = null), setKind(k.id), setError(null))}>
              {k.label}
            </Chip>
          ))}
        </div>
        <Textarea aria-label="Your message" rows={6} maxLength={FEEDBACK_MAX} value={message} onChange={(e) => ((id.current = null), setMessage(e.target.value))} placeholder={FEEDBACK_KINDS.find((k) => k.id === kind)?.ask ?? "What would you like to tell us?"} />
        {error && (
          <p role="alert" className="text-[13px] text-danger-600">
            {error}
          </p>
        )}
        <p className="text-[12px] text-ink-3">Sent to the WonderWorks team with your name, email and browser version{from ? `, and the page you came from (${from})` : ""}.</p>
        <Button type="submit" loading={busy} className="w-full sm:w-auto sm:self-start">
          Send
        </Button>
      </form>

      {sent === "unavailable" ? (
        <p className="mt-8 text-[13px] text-ink-3">What you sent before is unavailable right now.</p>
      ) : (
        !!sent?.length && (
          <section aria-label="What you sent" className="mt-8">
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-ink-3">What you sent</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-surface">
              {sent.map((f) => (
                <li key={f.id} className="px-4 py-3">
                  <p className="text-[12px] text-ink-3">
                    {kindLabel(f.kind)} · {relativeTime(f.at)} · {f.handled ? "Handled" : "Received"}
                  </p>
                  <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-[14px] text-ink">{f.message}</p>
                </li>
              ))}
            </ul>
          </section>
        )
      )}
    </div>
  );
}
