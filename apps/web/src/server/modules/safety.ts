/**
 * WonderWorks' shared safety layer for modules where people deal with each other: a block between two people and a report
 * of a listing, conversation, message or person, in the module-keyed `module_blocks` and `module_reports` tables.
 * Marketplace uses it first; any module with person-to-person dealings can. (Co-founders' own cofounder_blocks and
 * cofounder_reports predate it and stay until that module moves over.)
 *
 * Tenant isolation: a block is written under the blocker's own tenant and read back as "people hidden from this viewer"
 * (either direction); a report is written under the reporter's own tenant. Nobody is told they were blocked or reported.
 * One report per reporter and subject, so a count of reports is a count of different people.
 */
import { table } from "../db/table";
import { crashAlertsOn } from "../platform/crash";
import { suspendedIds, suspensionOf } from "../suspensions";
import { newId } from "@/lib/ids";

export type BlockRow = { module: string; blocker_tenant: string; blocked_tenant: string; created_at: string };
export type ReportKind = "listing" | "thread" | "message" | "person";
export type ReportRow = { id: string; module: string; reporter_tenant: string; subject_kind: ReportKind; subject_id: string; subject_tenant: string | null; reason: string; created_at: string };

export const blocks = () => table<BlockRow>("module_blocks");
export const reports = () => table<ReportRow>("module_reports");
const now = () => new Date().toISOString();

/** Block a person in a module (idempotent). The caller checked the person exists and isn't the caller. */
export async function blockPerson(module: string, blocker: string, blocked: string): Promise<void> {
  if (blocker === blocked) throw new Error("You can't block yourself.");
  await blocks().upsert({ module, blocker_tenant: blocker, blocked_tenant: blocked, created_at: now() }, ["module", "blocker_tenant", "blocked_tenant"]);
}

/** Everyone the viewer must not see, and who must not see them: those they blocked, those who blocked them, and anyone suspended. */
export async function hiddenFrom(module: string, viewer: string): Promise<Set<string>> {
  const [mine, theirs, suspended] = await Promise.all([blocks().find({ module, blocker_tenant: viewer }), blocks().find({ module, blocked_tenant: viewer }), suspendedIds(viewer)]);
  return new Set([...mine.map((b) => b.blocked_tenant), ...theirs.map((b) => b.blocker_tenant), ...suspended]);
}

/** Whether two people are kept apart: either blocked the other, or either is suspended. */
export async function blockedBetween(module: string, a: string, b: string): Promise<boolean> {
  if ((await suspensionOf(a)) || (await suspensionOf(b))) return true;
  return !!(await blocks().one({ module, blocker_tenant: a, blocked_tenant: b })) || !!(await blocks().one({ module, blocker_tenant: b, blocked_tenant: a }));
}

/** Tell the team a report was filed (server/memberReports.ts, loaded only then: it reads tables whose modules import this file). */
export async function tellTeam(r: { module: string; kind: string; id: string; at: string }): Promise<void> {
  if (!crashAlertsOn()) return;
  try {
    (await import("../memberReports")).reportFiled(r);
  } catch (e) {
    console.error("[reports] couldn't tell the team:", e instanceof Error ? e.message : "unknown");
  }
}

/** File a report. A second report of the same subject by the same person changes nothing. */
export async function fileReport(module: string, reporter: string, subject: { kind: ReportKind; id: string; tenant?: string }, reason: string): Promise<{ id: string; repeated: boolean }> {
  const old = await reports().one({ module, reporter_tenant: reporter, subject_kind: subject.kind, subject_id: subject.id });
  if (old) return { id: old.id, repeated: true };
  const row: ReportRow = { id: newId("rpt"), module, reporter_tenant: reporter, subject_kind: subject.kind, subject_id: subject.id, subject_tenant: subject.tenant ?? null, reason: reason.slice(0, 500), created_at: now() };
  await reports().insert(row);
  await tellTeam({ module, kind: subject.kind, id: subject.id, at: row.created_at });
  return { id: row.id, repeated: false };
}

/** How many different people reported this subject. */
export async function reportCount(module: string, kind: ReportKind, id: string): Promise<number> {
  return new Set((await reports().find({ module, subject_kind: kind, subject_id: id })).map((r) => r.reporter_tenant)).size;
}

/** Account export: the reports the person filed and the people they blocked, in every module (not who they were). */
export async function exportSafety(tenantId: string): Promise<unknown> {
  const [filed, blocked] = await Promise.all([reports().find({ reporter_tenant: tenantId }, { limit: 5000 }), blocks().find({ blocker_tenant: tenantId }, { limit: 5000 })]);
  return { reportsYouFiled: filed.map((r) => ({ module: r.module, about: r.subject_kind, reason: r.reason, at: r.created_at })), blocksYouMade: blocked.length };
}

/**
 * Account erasure, in every module (found 2026-11-21 by the erasure coverage test: a report filed in any module's Find
 * outlived the account): the reports the person filed and those about them, and their blocks both ways.
 */
export async function eraseSafety(tenantId: string): Promise<void> {
  await reports().remove({ reporter_tenant: tenantId });
  await reports().remove({ subject_tenant: tenantId });
  await blocks().remove({ blocker_tenant: tenantId });
  await blocks().remove({ blocked_tenant: tenantId });
}
