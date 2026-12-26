"use client";
import { useState } from "react";
import type { FoundingList } from "@/server/network/founding";
import { FOUNDING_MAX } from "@/domain/network/founding";
import { Button } from "@/components/common/Button";
import { Input, Switch } from "@/components/common/Input";
import { toast } from "@/components/feedback/Toast";
import { LoadError, Loading, PageTitle, Panel, adminFetch, num, useAdmin } from "@/components/jobslake/ui";
import { formatDate } from "@/lib/format";

/** Admin → Founding members: who carries the badge, and the rule for it. Every change counts at once and can be undone. */
export default function FoundingMembersPage() {
  const { data, error, reload } = useAdmin<FoundingList>("founding-members");
  const [limit, setLimit] = useState<string>();
  const [busy, setBusy] = useState("");
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const wanted = Number(limit ?? data.rule.limit);
  const valid = Number.isInteger(wanted) && wanted > 0 && wanted <= FOUNDING_MAX;

  async function change(what: string, body: Record<string, unknown>, done: string) {
    setBusy(what);
    const r = await adminFetch("founding-members", { method: "PUT", body: JSON.stringify(body) });
    setBusy("");
    if (!r.ok) return toast.error("Couldn't change it", r.error.message);
    toast.success(done, "Profiles show it within a minute.");
    setLimit(undefined);
    reload();
  }

  return (
    <div className="max-w-3xl">
      <PageTitle title="Founding members" subtitle="The first members to join carry a Founding member badge on their profile. Test accounts never count." />
      <div className="mb-4 flex flex-col gap-4 text-[13px]">
        <div className="flex items-center gap-3">
          <Switch checked={data.rule.on} disabled={!!busy} label="Founding member badge" onChange={(on) => void change("on", { on }, on ? "Badge on" : "Badge off")} />
          <span className="font-medium text-ink">Show the badge</span>
        </div>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) void change("limit", { limit: wanted }, `The first ${num(wanted)} members have the badge`);
          }}
        >
          <label htmlFor="founding-limit" className="font-medium text-ink">
            How many members
          </label>
          <Input id="founding-limit" type="number" min={1} max={FOUNDING_MAX} value={limit ?? String(data.rule.limit)} onChange={(e) => setLimit(e.target.value)} className="w-28" />
          <Button type="submit" size="sm" loading={busy === "limit"} disabled={!!busy || !valid || wanted === data.rule.limit}>
            Save
          </Button>
        </form>
      </div>
      <Panel title={`Members in the order they joined (${num(data.count)} with the badge)`}>
        {data.people.length === 0 ? (
          <p className="py-4 text-[13px] text-ink-3">Nobody has joined yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {data.people.map((p) => (
              <li key={p.number} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 text-[13px]">
                <span className="w-8 shrink-0 tabular-nums text-ink-3">{p.number}</span>
                <div className="min-w-0 flex-1 basis-48 sm:max-w-sm">
                  <p data-as-written="" className="break-words font-medium text-ink">{p.name || "No name yet"}</p>
                  <p className="break-words text-[12px] text-ink-3">
                    {p.email && `${p.email} · `}joined {formatDate(p.joined, { day: "numeric", month: "short", year: "numeric" })}
                    {p.state === "left_out" ? " · left out" : p.state === "after" ? " · after the last badge" : ""}
                  </p>
                </div>
                {p.state !== "after" && (
                  <Button size="sm" variant="outline" loading={busy === String(p.number)} disabled={!!busy} onClick={() => void change(String(p.number), p.state === "left_out" ? { putBack: p.number } : { leaveOut: p.number }, p.state === "left_out" ? "Put back" : "Left out. The next member takes the place")}>
                    {p.state === "left_out" ? "Put back" : "Leave out"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {data.cut && <p className="mt-3 text-[12px] text-ink-3">Showing the first {num(data.people.length)} members.</p>}
      </Panel>
    </div>
  );
}
