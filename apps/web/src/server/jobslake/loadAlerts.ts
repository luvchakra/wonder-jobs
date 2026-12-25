/**
 * Emails the admins who were asked to wait for a source's listings: once when they're in Find, and once if loading fails.
 * Run after each delivery, collection and finished import, never on a timer of its own; with nobody waiting it is one
 * small read. "Loaded" is a real test of the source passing, not a guess from the collection's own report.
 */
import { siteUrl } from "@/lib/siteUrl";
import { EMAIL_COLORS, escapeHtml, renderEmailLayout } from "@/server/email/layout";
import { sendMail } from "@/server/notify";
import { testSourceById } from "./admin";
import { audit } from "./core";
import { loadState } from "./loading";
import { readWatches, sameWatch, saveWatches, type LoadWatch } from "./loadWatch";
import { getSource } from "./registry";

/** Longer than any collection's own schedule (the slowest runs every two weeks): past this, it isn't coming by itself. */
export const GIVE_UP_MS = 21 * 86_400_000;

type Outcome = { kind: "loaded"; valid: number } | { kind: "failed"; reason: string; /** Nobody waits for it any more. */ final?: true };

export function renderLoadAlert(w: Pick<LoadWatch, "name" | "sourceId">, o: Outcome, origin: string) {
  const link = `${origin}/platform/jobs-lake/sources/${encodeURIComponent(w.sourceId)}`;
  const head = o.kind === "loaded" ? `${w.name} has loaded` : `${w.name} didn't load`;
  const line = o.kind === "loaded" ? `Its listings are in Find now, and its test passed with ${o.valid.toLocaleString("en")} valid listings.` : `${o.reason.replace(/\.?$/, ".")} ${o.final ? "Sources → Import shows where it stands." : "It's tried again on its next collection, and you'll hear if that works."}`;
  const mail = renderEmailLayout({
    origin,
    preheader: line,
    bodyHtml: `<div style="font-size:18px;font-weight:700;margin:0 0 12px">${escapeHtml(head)}</div>
<div style="font-size:14px;line-height:1.55;margin:0 0 14px">${escapeHtml(line)}</div>
<div style="font-size:14px"><a href="${escapeHtml(link)}" style="color:${EMAIL_COLORS.brand600}">Open the source</a></div>`,
    bodyText: `${head}\n\n${line}\n\nOpen the source: ${link}`,
    reason: "You're getting this because you tested or imported this source in WonderWorks and were asked to wait.",
    settingsLink: false,
  });
  return { subject: `WonderWorks: ${head}`, ...mail };
}

export interface SettleDeps {
  now?: () => number;
  send?: typeof sendMail;
  /** What became of the source; null while it is still loading. */
  outcome?: (sourceId: string) => Promise<Outcome | null>;
}

async function outcomeOf(sourceId: string): Promise<Outcome | null> {
  const src = await getSource(sourceId);
  if (!src) return { kind: "failed", reason: "The source was removed", final: true };
  const s = await loadState(src);
  if (!s || s.state === "loading" || s.state === "not_started") return null;
  if (s.state === "failed") return { kind: "failed", reason: `Its last collection failed: ${s.reason}` };
  const r = await testSourceById(sourceId, "schedule");
  if (!r.ok || r.value.waiting) return null;
  if (r.value.ok) return { kind: "loaded", valid: r.value.valid };
  return { kind: "failed", reason: r.value.error ?? r.value.checks.find((c) => !c.ok)?.detail ?? "Its test failed" };
}

export async function settleLoadAlerts(deps: SettleDeps = {}): Promise<{ sent: number; left: number }> {
  const now = (deps.now ?? Date.now)();
  const watches = await readWatches();
  if (!watches.length) return { sent: 0, left: 0 };
  const seen = new Map<string, Outcome | null>();
  let sent = 0;
  for (const w of watches) {
    if (!seen.has(w.sourceId)) seen.set(w.sourceId, await (deps.outcome ?? outcomeOf)(w.sourceId).catch(() => null));
    const late = now - Date.parse(w.at) > GIVE_UP_MS;
    let o = seen.get(w.sourceId) ?? null;
    if (!o && late) o = { kind: "failed", reason: "Its listings still haven't arrived after three weeks", final: true };
    if (!o) continue;
    const others = async () => (await readWatches()).filter((x) => !sameWatch(x, w));
    if (o.kind === "failed" && w.failedAt) {
      // Already told. Stop waiting once it is past hope.
      if (late) await saveWatches(await others());
      continue;
    }
    // Saved before sending, so two runs at once don't both write; put back when the email didn't go, for the next run.
    await saveWatches(o.kind === "loaded" || o.final ? await others() : [...(await others()), { ...w, failedAt: new Date(now).toISOString() }]);
    const r = await (deps.send ?? sendMail)({ to: w.by, ...renderLoadAlert(w, o, siteUrl().origin) });
    if (r.sent) sent++;
    else await saveWatches([...(await others()), w]);
    await audit("schedule", r.sent ? "source.load_alert_sent" : "source.load_alert_failed", w.sourceId, { outcome: o.kind });
  }
  return { sent, left: (await readWatches()).length };
}
