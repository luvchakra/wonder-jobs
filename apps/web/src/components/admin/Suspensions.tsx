"use client";
import { useState } from "react";
import type { MemberReportRow } from "@/server/memberReports";
import type { Suspension } from "@/server/suspensions";
import { Button } from "@/components/common/Button";
import { Textarea } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { toast } from "@/components/feedback/Toast";
import { Panel, adminFetch, num } from "@/components/jobslake/ui";
import { formatDate, relativeTime } from "@/lib/format";

const send = (body: Record<string, unknown>) => adminFetch<Record<string, unknown>>("moderation", { method: "POST", body: JSON.stringify(body) });

/** Admin → Moderation: everyone suspended now, and lifting it. Nothing shows while nobody is. */
export function SuspendedPeople({ people, onDone }: { people: Suspension[]; onDone: () => void }) {
  const [busy, setBusy] = useState("");
  if (!people.length) return null;
  async function lift(p: Suspension) {
    setBusy(p.id);
    const r = await send({ action: "lift", id: p.id });
    setBusy("");
    if (!r.ok) return toast.error("Couldn't lift it", r.error.message);
    toast.success("Suspension lifted", "They can use WonderWorks again.");
    onDone();
  }
  return (
    <Panel title={`Suspended people (${num(people.length)})`}>
      <ul className="flex flex-col divide-y divide-line">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[13px]">
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium text-ink">{p.until ? "A deleted account" : p.name || "Name unavailable"}</p>
              <p className="break-words text-[12px] text-ink-3">{p.until ? `Deleted while suspended. Its email can't sign up again until ${formatDate(p.until, { day: "numeric", month: "short", year: "numeric" })}.` : `Suspended by ${p.by} ${relativeTime(p.at)}: ${p.reason}`}</p>
            </div>
            <Button size="sm" variant="outline" loading={busy === p.id} disabled={!!busy} onClick={() => lift(p)}>
              Lift
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Asks for the reason, which the person is told, then suspends whoever is behind the report. */
export function SuspendDialog({ row, onClose, onDone }: { row: MemberReportRow; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title={`Suspend ${row.name || "this person"}?`}
      description="They can't use WonderWorks, and other members don't see their profile or posts, until you lift it. Nothing is deleted."
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={busy}
            disabled={!reason.trim()}
            onClick={async () => {
              setBusy(true);
              const r = await send({ action: "suspend", key: row.key, reason });
              setBusy(false);
              if (!r.ok) return toast.error("Couldn't suspend them", r.error.message);
              toast.success("Suspended", "It takes effect within a minute.");
              onDone();
            }}
          >
            Suspend
          </Button>
        </div>
      }
    >
      <label className="flex flex-col gap-1 text-[12px] text-ink-3">
        Reason. They will read this, so don&apos;t say who reported them.
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />
      </label>
    </Modal>
  );
}
