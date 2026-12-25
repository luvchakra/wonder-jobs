"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/common/Button";
import { Field, Input, Switch } from "@/components/common/Input";
import { adminFetch, LoadError, Loading, Note, num, PageTitle, Panel, useAdmin } from "@/components/jobslake/ui";
import { cn } from "@/lib/cn";
import { AI_FEATURES, MAX_LIMIT_USD, type AiBudgetChange, type AiReport, type AiTally } from "@/domain/ai/budget";

const PROVIDER: Record<string, string> = { anthropic: "Anthropic", openai: "OpenAI", gemini: "Google Gemini" };
/** Small amounts keep their fractions of a cent: an answer can cost less than one. */
const usd = (micros: number) => `$${(micros / 1e6).toFixed(micros > 0 && micros < 100_000 ? 4 : 2)}`;
const monthName = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

function Usage({ title, first, rows }: { title: string; first: string; rows: { name: string; t: AiTally }[] }) {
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
                <th scope="col" className="py-1.5 pl-3 font-medium">Done without AI</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ name, t }) => (
                <tr key={name} className="border-b border-line text-right tabular-nums text-ink-2 last:border-0">
                  <th scope="row" className="whitespace-nowrap py-2 pr-3 text-left font-medium text-ink">{name}</th>
                  <td className="px-3 py-2">{usd(t.micros)}</td>
                  <td className="px-3 py-2">{num(t.calls)}</td>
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

/** One monthly limit, saved on its own. */
function LimitForm({ id, label, hint, value, busy, onSave }: { id: string; label: string; hint: string; value: number; busy: boolean; onSave: (usd: number) => Promise<boolean> }) {
  const [text, setText] = useState<string | null>(null);
  const typed = Number(text);
  const valid = text !== null && text.trim() !== "" && typed >= 0 && typed <= MAX_LIMIT_USD && typed !== value;
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (valid && !busy && (await onSave(typed))) setText(null);
      }}
    >
      <Field label={label} htmlFor={id} hint={hint} className="min-w-0 flex-1 basis-60">
        <Input id={id} type="number" inputMode="decimal" min={0} max={MAX_LIMIT_USD} step="0.01" value={text ?? String(value)} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Button type="submit" loading={busy} disabled={!valid} aria-label={`Save limit: ${label}`}>
        Save limit
      </Button>
    </form>
  );
}

/** How much of a limit is spent. */
function Spent({ micros, limitUsd }: { micros: number; limitUsd: number }) {
  const share = limitUsd ? Math.min(1, micros / (limitUsd * 1e6)) : 1;
  return (
    <>
      <p className="text-[22px] font-semibold tabular-nums tracking-tight text-ink">
        {usd(micros)} <span className="text-[14px] font-normal text-ink-3">of ${limitUsd.toFixed(2)}</span>
      </p>
      <div role="progressbar" aria-label="Share of the monthly limit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-2 h-2 rounded-full bg-bg-soft">
        <div className={cn("h-2 rounded-full", share >= 0.95 ? "bg-danger-600" : share >= 0.8 ? "bg-warning-600" : "bg-brand-500")} style={{ width: `${share * 100}%` }} />
      </div>
    </>
  );
}
const stopped = (at: string) => `Since ${when(at)} (India time), a request that could pass the limit is done without AI. A small one may still fit. It starts again on the 1st, or when you raise the limit.`;

/**
 * AI usage (owner, 2026-12-25: "Show the usage of this feature in the platform admin … give an option to turn it off … a
 * maximum threshold of $5 by default"): this month's cost against the one limit, the switch, what each feature costs with
 * its own switch, and usage by day and month. The path keeps its first name, from when it was Ask Wonder's alone.
 */
export default function AiUsagePage() {
  const { data, error, reload } = useAdmin<{ report: AiReport }>("ask-wonder");
  const [saved, setSaved] = useState<AiReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const r = saved ?? data?.report;

  const save = async (to: AiBudgetChange) => {
    setBusy(true);
    setFailed(null);
    const res = await adminFetch<{ report: AiReport }>("ask-wonder", { method: "PUT", body: JSON.stringify(to) });
    setBusy(false);
    if (res.ok) setSaved(res.data.report);
    else setFailed(res.error.message);
    return res.ok;
  };

  const shared = (r?.features ?? []).filter((f) => f.limitUsd === undefined);
  const total = (k: "calls" | "free") => shared.reduce((n, f) => n + f[k], 0);
  return (
    <>
      <PageTitle title="AI usage" subtitle="What WonderWorks AI costs, and the most it may spend. Turned off or at the limit, each feature goes on without AI." />
      {error && <LoadError error={error} onRetry={reload} />}
      {!r && !error && <Loading />}
      {r && (
        <div className="flex flex-col gap-4">
          <Panel title={`Spent in ${monthName(r.month)}`}>
            <Spent micros={r.sharedMicros} limitUsd={r.limitUsd} />
            <p className="mt-2 text-[12px] text-ink-3">
              {num(total("calls"))} requests sent to AI and {num(total("free"))} done without it, across all members.
            </p>
            {(!r.enabled || r.stoppedAt || !r.model || !r.model.price) && (
              <div className="mt-3">
                <Note tone="warning">
                  {!r.model ? (
                    <>No AI key is set, so nothing is spent. Add one in <Link href="/platform/jobs-lake/platform-keys" className="font-semibold underline">Platform keys</Link>.</>
                  ) : !r.enabled ? (
                    "AI is off. Every feature goes on without it."
                  ) : !r.model.price ? (
                    `The price of ${r.model.name} isn't known here, so it isn't used. Every feature goes on without AI.`
                  ) : (
                    stopped(r.stoppedAt!)
                  )}
                </Note>
              </div>
            )}
          </Panel>

          <Panel title="Controls">
            <div className="flex flex-col gap-4 text-[13px]">
              <div className="flex items-center justify-between gap-4">
                <span>
                  <span className="font-medium text-ink">WonderWorks AI</span>
                  <span className="block text-[12px] text-ink-3">Every feature, for every member, from their next request.</span>
                </span>
                <Switch checked={r.enabled} onChange={(v) => void save({ enabled: v })} label="WonderWorks AI" disabled={busy} />
              </div>
              <div className="border-t border-line pt-4">
                <LimitForm id="ai-limit" label="Monthly limit (US dollars)" hint="All members together. Admins get an email when it's reached. Starts again on the 1st, India time." value={r.limitUsd} busy={busy} onSave={(limitUsd) => save({ limitUsd })} />
              </div>
              {failed && <p role="alert" className="text-[12px] text-danger-600">{failed}</p>}
              {r.updatedBy && r.updatedAt && <p className="text-[12px] text-ink-4">Last changed by {r.updatedBy}, {when(r.updatedAt)}.</p>}
            </div>
          </Panel>

          {r.features.map((f) =>
            f.limitUsd === undefined ? null : (
              <Panel key={f.id} title={`${AI_FEATURES[f.id].label}: its own limit`}>
                <Spent micros={f.micros} limitUsd={f.limitUsd} />
                {f.stoppedAt && (
                  <div className="mt-3">
                    <Note tone="warning">{stopped(f.stoppedAt)}</Note>
                  </div>
                )}
                <div className="mt-4">
                  <LimitForm id={`ai-limit-${f.id}`} label={`Monthly limit for ${AI_FEATURES[f.id].label} (US dollars)`} hint="Counted apart from the limit above." value={f.limitUsd} busy={busy} onSave={(limitUsd) => save({ feature: { id: f.id, limitUsd } })} />
                </div>
              </Panel>
            ),
          )}

          <Panel title="By feature, this month">
            <ul className="divide-y divide-line text-[13px]">
              {r.features.map((f) => (
                <li key={f.id} className="flex items-center gap-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-ink">{AI_FEATURES[f.id].label}</span>
                    <span className="block text-[12px] text-ink-3">
                      {num(f.calls)} sent to AI{f.free > 0 ? `, ${num(f.free)} without` : ""}. Without AI: {AI_FEATURES[f.id].without}.
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ink">{usd(f.micros)}</span>
                  <Switch checked={f.on} onChange={(on) => void save({ feature: { id: f.id, on } })} label={`AI for ${AI_FEATURES[f.id].label}`} disabled={busy || !r.enabled} />
                </li>
              ))}
            </ul>
          </Panel>

          <Usage title="By day" first="Day" rows={r.days.map((t) => ({ name: dayName(t.key), t }))} />
          <Usage title="By month" first="Month" rows={r.months.map((t) => ({ name: monthName(t.key), t }))} />
          <p className="text-[12px] text-ink-3">
            {r.model?.price ? `Counted from the tokens ${PROVIDER[r.model.provider] ?? r.model.provider} reports for ${r.model.name}, at $${r.model.price.input} per million in and $${r.model.price.output} out. ` : ""}
            Your provider&apos;s bill is the final word, and taxes aren&apos;t included. A member&apos;s own AI key isn&apos;t counted: they pay for it themselves.
          </p>
        </div>
      )}
    </>
  );
}
