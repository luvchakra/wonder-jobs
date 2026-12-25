"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { Field, Input, Switch } from "@/components/common/Input";
import { adminFetch, LoadError, Loading, Note, num, PageTitle, Panel, useAdmin } from "@/components/jobslake/ui";
import { cn } from "@/lib/cn";
import type { PlatformUsageReport } from "@/domain/ai/platformUsage";
import { MAX_LIMIT_USD, type AskAiReport, type AskTally } from "@/domain/ask/budget";

const PROVIDER: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", gemini: "Google Gemini" };
/** Small amounts keep their fractions of a cent: an answer can cost less than one. */
const usd = (micros: number) => `$${(micros / 1e6).toFixed(micros > 0 && micros < 100_000 ? 4 : 2)}`;
const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Usage({ title, first, rows }: { title: string; first: string; rows: { name: string; t: AskTally }[] }) {
  return (
    <Panel title={title}>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line text-right text-[12px] text-ink-3">
                <th scope="col" className="py-1.5 pr-3 text-left font-medium">{first}</th>
                <th scope="col" className="px-3 py-1.5 font-medium">Cost</th>
                <th scope="col" className="px-3 py-1.5 font-medium">Sent to AI</th>
                <th scope="col" className="px-3 py-1.5 font-medium">Requests read</th>
                <th scope="col" className="py-1.5 pl-3 font-medium">Free results</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ name, t }) => (
                <tr key={name} className="border-b border-line text-right tabular-nums text-ink-2 last:border-0">
                  <th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-medium text-ink">{name}</th>
                  <td className="px-3 py-2">{usd(t.micros)}</td>
                  <td className="px-3 py-2">{num(t.answers)}</td>
                  <td className="px-3 py-2">{num(t.reads)}</td>
                  <td className="py-2 pl-3">{num(t.free)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-4 text-center text-[13px] text-ink-4">No data yet</p>
      )}
    </Panel>
  );
}

/** Every other feature on WonderWorks' own AI key (WJ-1573): this month by feature, earlier months as totals. */
function Others({ report }: { report: PlatformUsageReport }) {
  const [now, ...earlier] = report.months;
  const cost = (t: { micros: number; uncosted: number; calls: number }) => (t.uncosted === t.calls ? "Not known" : `${usd(t.micros)}${t.uncosted ? " or more" : ""}`);
  const rows = now ? [...now.features.map((f) => ({ ...f, bold: false })), { ...now.total, name: `All in ${monthName(now.key)}`, bold: true }, ...earlier.map((m) => ({ ...m.total, name: monthName(m.key), bold: false }))] : [];
  return (
    <Panel title={now ? `Other AI features in ${monthName(now.key)}` : "Other AI features"}>
      <p className="mb-2 text-[12px] text-ink-3">
        Drafts, matching, course suggestions and the rest on WonderWorks&apos; own key, across all members. The limit above doesn&apos;t cover them.{report.since ? ` Counted since ${when(report.since)}.` : ""}
      </p>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line text-right text-[12px] text-ink-3">
                <th scope="col" className="py-1.5 pr-3 text-left font-medium">Feature</th>
                <th scope="col" className="px-3 py-1.5 font-medium">Cost</th>
                <th scope="col" className="px-3 py-1.5 font-medium">Calls</th>
                <th scope="col" className="py-1.5 pl-3 font-medium">Tokens</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.name} className={cn("border-b border-line text-right tabular-nums text-ink-2 last:border-0", f.bold && "font-semibold text-ink")}>
                  <th scope="row" className={cn("whitespace-nowrap py-2 pr-3 text-left text-ink", f.bold ? "font-semibold" : "font-medium")}>{f.name}</th>
                  <td className="whitespace-nowrap px-3 py-2">{cost(f)}</td>
                  <td className="px-3 py-2">{num(f.calls)}</td>
                  <td className="py-2 pl-3">{num(f.inputTokens + f.outputTokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-4 text-center text-[13px] text-ink-4">No data yet</p>
      )}
    </Panel>
  );
}

/**
 * Ask Wonder AI (owner, 2026-12-25: "Show the usage of this feature in the platform admin … give an option to turn it off
 * … a maximum threshold of $5 by default"): this month's cost against the limit, the switch, the limit, and usage by day
 * and month.
 */
export default function AskWonderAiPage() {
  const { data, error, reload } = useAdmin<{ report: AskAiReport; others: PlatformUsageReport }>("ask-wonder");
  const [saved, setSaved] = useState<AskAiReport | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const r = saved ?? data?.report;

  const save = async (to: { enabled?: boolean; limitUsd?: number }) => {
    setBusy(true);
    setFailed(null);
    const res = await adminFetch<{ report: AskAiReport }>("ask-wonder", { method: "PUT", body: JSON.stringify(to) });
    setBusy(false);
    if (!res.ok) return setFailed(res.error.message);
    setSaved(res.data.report);
    if (to.limitUsd !== undefined) setLimit(null);
  };

  const cap = (r?.limitUsd ?? 0) * 1e6;
  const share = r ? (cap ? Math.min(1, r.thisMonth.micros / cap) : 1) : 0;
  const typed = limit === null ? NaN : Number(limit);
  const valid = limit !== null && limit.trim() !== "" && typed >= 0 && typed <= MAX_LIMIT_USD;
  return (
    <>
      <PageTitle title="Ask Wonder AI" subtitle="What Ask Wonder's AI costs, and the most it may spend. Turned off or at the limit, questions get the free results: Help answers, courses and searches." />
      {error && <LoadError error={error} onRetry={reload} />}
      {!r && !error && <Loading />}
      {r && (
        <div className="flex flex-col gap-4">
          <Panel title={`Spent in ${monthName(r.month)}`}>
            <p className="text-[22px] font-semibold tabular-nums tracking-tight text-ink">
              {usd(r.thisMonth.micros)} <span className="text-[14px] font-normal text-ink-3">of ${r.limitUsd.toFixed(2)}</span>
            </p>
            <div role="progressbar" aria-label="Share of the monthly limit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-2 h-2 rounded-full bg-bg-soft">
              <div className={cn("h-2 rounded-full", share >= 0.95 ? "bg-danger-600" : share >= 0.8 ? "bg-warning-600" : "bg-brand-500")} style={{ width: `${share * 100}%` }} />
            </div>
            <p className="mt-2 text-[12px] text-ink-3">
              {num(r.thisMonth.answers)} questions sent to AI, {num(r.thisMonth.reads)} requests read and {num(r.thisMonth.free)} questions given free results, across all members.
            </p>
            {(!r.enabled || r.stoppedAt || !r.model || !r.model.price) && (
              <div className="mt-3">
                <Note tone="warning">
                  {!r.model ? (
                    <>No AI key is set, so nothing is spent. Add one in <Link href="/platform/jobs-lake/platform-keys" className="font-semibold underline">Platform keys</Link>.</>
                  ) : !r.enabled ? (
                    "AI is off. Every question gets the free results."
                  ) : !r.model.price ? (
                    `The price of ${r.model.name} isn't known here, so it isn't used. Questions get the free results.`
                  ) : (
                    `The limit was reached on ${when(r.stoppedAt!)} (India time). Questions get the free results until next month, or until you raise the limit.`
                  )}
                </Note>
              </div>
            )}
          </Panel>

          <Panel title="Controls">
            <div className="flex flex-col gap-4 text-[13px]">
              <div className="flex items-center justify-between gap-4">
                <span>
                  <span className="font-medium text-ink">AI in Ask Wonder</span>
                  <span className="block text-[12px] text-ink-3">For every member, from their next question.</span>
                </span>
                <Switch checked={r.enabled} onChange={(v) => void save({ enabled: v })} label="AI in Ask Wonder" disabled={busy} />
              </div>
              <form
                className="flex flex-wrap items-end gap-3 border-t border-line pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (valid && !busy) void save({ limitUsd: typed });
                }}
              >
                <Field label="Monthly limit (US dollars)" htmlFor="ask-limit" hint="For all members together. Starts again on the 1st, India time." className="min-w-0 flex-1 basis-60">
                  <Input id="ask-limit" type="number" inputMode="decimal" min={0} max={MAX_LIMIT_USD} step="0.01" value={limit ?? String(r.limitUsd)} onChange={(e) => setLimit(e.target.value)} />
                </Field>
                <Button type="submit" loading={busy} disabled={!valid || typed === r.limitUsd}>
                  Save limit
                </Button>
              </form>
              {failed && <p role="alert" className="text-[12px] text-danger-600">{failed}</p>}
              {r.updatedBy && r.updatedAt && <p className="text-[12px] text-ink-4">Last changed by {r.updatedBy}, {when(r.updatedAt)}.</p>}
            </div>
          </Panel>

          <Usage title="By day" first="Day" rows={r.days.map((t) => ({ name: dayName(t.key), t }))} />
          <Usage title="By month" first="Month" rows={r.months.map((t) => ({ name: monthName(t.key), t }))} />
          {data && <Others report={data.others} />}
          <p className="text-[12px] text-ink-3">
            {r.model?.price ? `Counted from the tokens ${PROVIDER[r.model.provider] ?? r.model.provider} reports for ${r.model.name}, at $${r.model.price.input} per million in and $${r.model.price.output} out. ` : ""}
            Your provider&apos;s bill is the final word, and taxes aren&apos;t included.
          </p>
        </div>
      )}
    </>
  );
}
