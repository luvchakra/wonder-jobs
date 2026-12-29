"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FEEDBACK_KINDS, FEEDBACK_NAME, kindLabel, type FeedbackKind, type InboxMessage } from "@/domain/feedback/feedback";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Select, Switch } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";
import { LoadError, Loading, PageTitle, Panel, adminFetch, num, useAdmin } from "@/components/jobslake/ui";
import { relativeTime } from "@/lib/format";

type Kind = "all" | FeedbackKind | "contact";

/**
 * Admin → Feedback / complaints (owner, 2026-12-23): what members sent from there, and what came through the contact form,
 * which is kept in the same place. Each can be answered by email and marked handled; the member sees "Handled". A
 * customer ticket links to its one message (`?message=`).
 */
export default function FeedbackInboxPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Inbox />
    </Suspense>
  );
}

function Inbox() {
  const one = useSearchParams().get("message");
  const { data, error, reload } = useAdmin<{ rows: InboxMessage[]; limit: number; button: boolean }>(one ? `feedback?message=${encodeURIComponent(one)}` : "feedback");
  const [state, setState] = useState<"open" | "handled">("open");
  const [kind, setKind] = useState<Kind>("all");
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const ofKind = data.rows.filter((r) => kind === "all" || (kind === "contact" ? !r.kind : r.kind === kind));
  const open = ofKind.filter((r) => !r.handledAt);
  const rows = one ? data.rows.filter((r) => r.id === one) : state === "open" ? open : ofKind.filter((r) => r.handledAt);

  async function mark(r: InboxMessage) {
    setBusy(r.id);
    const res = await adminFetch("feedback", { method: "POST", body: JSON.stringify({ id: r.id, handled: !r.handledAt }) });
    setBusy(null);
    if (!res.ok) return toast.error("Couldn't change it", res.error.message);
    reload();
  }

  async function show(on: boolean) {
    setSaving(true);
    const res = await adminFetch("feedback", { method: "PUT", body: JSON.stringify({ button: on }) });
    setSaving(false);
    if (!res.ok) return toast.error("Couldn't change it", res.error.message);
    toast.success(on ? "Button on" : "Button off", "Members see the change within a few minutes, when they next load the app.");
    reload();
  }

  return (
    <>
      <PageTitle title={FEEDBACK_NAME} subtitle="What members sent us, and messages from the contact form." />
      <div className="mb-4 flex items-center gap-3 text-[13px]">
        <Switch checked={data.button} onChange={(on) => void show(on)} label={`${FEEDBACK_NAME} button`} disabled={saving} />
        <span>
          <span className="font-medium text-ink">{FEEDBACK_NAME} button in the sidebar</span>
          <span className="block text-[12px] text-ink-3">On tablets and computers. Members also find it in the avatar menu, its only place on a phone.</span>
        </span>
      </div>
      <Panel
        title={one ? "One message" : `${state === "open" ? "Open" : "Handled"} (${num(rows.length)})`}
        action={
          one ? (
            <Link href="/platform/jobs-lake/feedback" className="text-[13px] text-brand-600 underline underline-offset-2">
              All messages
            </Link>
          ) : (
          <div className="flex gap-2">
            <Select aria-label="Status" value={state} onChange={(e) => setState(e.target.value as "open" | "handled")} className="w-32">
              <option value="open">Open</option>
              <option value="handled">Handled</option>
            </Select>
            <Select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="w-40">
              <option value="all">Every kind</option>
              {FEEDBACK_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
              <option value="contact">Contact form</option>
            </Select>
          </div>
          )
        }
      >
        {rows.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-ink-3">{one ? "That message is gone." : data.rows.length === 0 ? "Nobody has written yet." : state === "open" ? "Nothing open here." : "Nothing handled here yet."}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-1.5 py-3 text-[13px]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={r.kind === "issue" || r.kind === "complaint" ? "warning" : r.kind ? "brand" : "neutral"}>{r.kind ? kindLabel(r.kind) : `Contact form: ${r.topic}`}</Badge>
                  <span className="text-ink-3">
                    {relativeTime(r.at)}
                    {r.ticket && ` · ${r.ticket}`}
                  </span>
                </div>
                <p className="whitespace-pre-wrap break-words text-[14px] text-ink">{r.message}</p>
                <p className="break-words text-[12px] text-ink-3">
                  {r.name}
                  {r.email && ` · ${r.email}`}
                  {r.page && ` · from ${r.page}`}
                </p>
                {r.device && <p className="break-words text-[11px] text-ink-4">{r.device}</p>}
                <div className="mt-1 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" loading={busy === r.id} onClick={() => mark(r)}>
                    {r.handledAt ? "Open again" : "Mark handled"}
                  </Button>
                  {r.email && (
                    <Button size="sm" variant="ghost" external href={`mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(r.kind === "complaint" ? "Your complaint to WonderWorks" : "Your message to WonderWorks")}`}>
                      Reply by email
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {data.rows.length >= data.limit && <p className="mt-3 text-[12px] text-ink-3">Showing the latest {num(data.limit)} messages.</p>}
      </Panel>
    </>
  );
}
