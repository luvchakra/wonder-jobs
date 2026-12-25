"use client";
import { useState } from "react";
import type { MemberAction, MemberReportRow, MemberSubject } from "@/server/memberReports";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Select } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";
import { Panel, adminFetch, num } from "@/components/jobslake/ui";
import { moduleById } from "@/modules/registry";
import { relativeTime } from "@/lib/format";

const KIND: Record<MemberSubject, string> = { person: "Person", team: "Team", post: "Post", comment: "Comment", discussion: "Discussion", reply: "Reply", review: "Course review", message: "Private message", conversation: "Conversation" };
const DONE: Record<MemberAction, string> = { reviewed: "Marked reviewed", hide: "Hidden from members", show: "Shown again" };

/** Admin → Moderation: the people, posts and messages members reported, the waiting ones first. Never who reported. */
export function MemberReports({ rows, onSuspend, onDone }: { rows: MemberReportRow[]; onSuspend: (r: MemberReportRow) => void; onDone: () => void }) {
  const [state, setState] = useState<"open" | "reviewed">("open");
  const [busy, setBusy] = useState("");
  const shown = rows.filter((r) => r.open === (state === "open"));

  async function decide(r: MemberReportRow, decision: MemberAction) {
    setBusy(`${r.key}:${decision}`);
    const res = await adminFetch("moderation", { method: "POST", body: JSON.stringify({ action: "member", key: r.key, decision }) });
    setBusy("");
    if (!res.ok) return toast.error("Couldn't do that", res.error.message);
    toast.success(DONE[decision]);
    onDone();
  }

  return (
    <Panel
      title={`People, posts and messages (${num(shown.length)})`}
      action={
        <Select aria-label="Which reports" value={state} onChange={(e) => setState(e.target.value as "open" | "reviewed")} className="w-36">
          <option value="open">Waiting</option>
          <option value="reviewed">Reviewed</option>
        </Select>
      }
    >
      {shown.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-ink-3">{state === "open" ? "No reports waiting." : "Nothing reviewed yet."}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {shown.map((r) => (
            <li key={r.key} className="flex flex-col gap-1.5 py-3 text-[13px]">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">{KIND[r.kind]}</Badge>
                <span className="min-w-0 break-words font-medium text-ink">{r.name || (r.gone ? "Deleted since" : "Name unavailable")}</span>
                <span className="text-ink-3">{r.module === "network" ? "Network" : r.module === "skillup" ? "Skill Up" : (moduleById(r.module)?.label ?? r.module)}</span>
                {r.hidden && <Badge tone="warning">Hidden</Badge>}
                {r.suspended && <Badge tone="danger">Suspended</Badge>}
              </div>
              {r.text && <p className="whitespace-pre-wrap break-words text-[14px] text-ink">{r.text}</p>}
              <p className="break-words text-[12px] text-ink-3">
                {`${num(r.reports)} ${r.reports === 1 ? "person" : "people"} reported it, last ${relativeTime(r.lastReportAt)}${r.reasons.length ? `: ${r.reasons.map((x) => `“${x}”`).join(", ")}` : ""}`}
                {r.at ? ` · Reviewed by ${r.by} ${relativeTime(r.at)}` : ""}
              </p>
              <div className="flex flex-wrap gap-2">
                {r.open && (
                  <Button size="sm" variant="outline" loading={busy === `${r.key}:reviewed`} disabled={!!busy} onClick={() => decide(r, "reviewed")}>
                    Mark reviewed
                  </Button>
                )}
                {r.canHide && (
                  <Button size="sm" variant="outline" loading={busy === `${r.key}:${r.hidden ? "show" : "hide"}`} disabled={!!busy} onClick={() => decide(r, r.hidden ? "show" : "hide")}>
                    {r.hidden ? "Show again" : "Hide"}
                  </Button>
                )}
                {r.canSuspend && (
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => onSuspend(r)}>
                    Suspend
                  </Button>
                )}
                {r.href && (
                  <Button size="sm" variant="ghost" href={r.href}>
                    Open
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
