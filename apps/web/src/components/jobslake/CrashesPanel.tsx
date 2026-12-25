"use client";
import type { CrashGroup } from "@/domain/platform/crash";
import { relativeTime } from "@/lib/format";
import { LoadError, Loading, Panel, num, useAdmin } from "@/components/jobslake/ui";

/** Admin → Health: what broke on the live site lately. Each new crash is also emailed to the team addresses. */
export function CrashesPanel() {
  const { data, error, reload } = useAdmin<{ crashes: CrashGroup[] }>("crashes");
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Loading rows={1} />;
  return (
    <Panel title={data.crashes.length ? `Crashes · ${data.crashes.length}` : "Crashes"} className="mb-4">
      {data.crashes.length ? (
        <ul className="divide-y divide-line">
          {data.crashes.map((c) => (
            <li key={c.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <p className="break-words text-[14px] font-medium text-ink">{c.where}</p>
                <p className="break-words text-[13px] text-ink-3">{c.message}</p>
              </div>
              <p className="shrink-0 text-[12px] text-ink-3">
                {c.side === "server" ? "Server" : (c.device ?? "Browser")} · at least {num(c.count)} {c.count === 1 ? "time" : "times"} · {relativeTime(c.last)} · {c.mailedAt ? "emailed" : "not emailed"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-2 text-[13px] text-ink-4">Nothing has broken in the last 30 days.</p>
      )}
    </Panel>
  );
}
