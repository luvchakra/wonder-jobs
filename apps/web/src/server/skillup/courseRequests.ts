/**
 * Courses members ask for (owner, 2026-12-26), kept in `course_requests`. A member reads only their own (tenant
 * filter); the whole list is read, and answered, only behind `requireAdmin`.
 */
import { OPEN_MAX, readRequest, requestFacts, similarCourses, topicKey, type AdminRequest, type MyRequest, type RequestInput, type RequestStatus } from "@/domain/skills/courseRequests";
import type { Session } from "../auth";
import { table } from "../db/table";
import { HiringError } from "../hiring";
import { foundingAmong } from "../network/founding";
import { COURSES } from "./courses";

export type CourseRequestRow = {
  id: string;
  tenant_id: string;
  name: string;
  email: string;
  topic: string;
  covers: string;
  field: string | null;
  level: string | null;
  goal: string | null;
  format: string | null;
  status: RequestStatus;
  course: string | null;
  created_at: string;
  updated_at: string;
};
const requests = () => table<CourseRequestRow>("course_requests");
/** What the admin's list reads at most, newest first. */
export const REQUESTS_LIMIT = 500;

/** Only what the member needs: never the account id. */
function shown(r: CourseRequestRow): MyRequest {
  const choices = readRequest(r);
  return { ...("input" in choices ? choices.input : { topic: r.topic, covers: r.covers }), id: r.id, at: r.created_at, status: r.status, ...(r.status === "added" && r.course ? { course: r.course } : {}) };
}

/** What this member asked for, newest first. */
export async function myRequests(s: Session): Promise<MyRequest[]> {
  return (await requests().find({ tenant_id: s.tenantId }, { order: "created_at", desc: true, limit: 50 })).map(shown);
}

/**
 * Keep one request. `id` is made by the browser per request, so a retried press is the same one: neither stored nor
 * emailed twice (`repeated`).
 */
export async function requestCourse(s: Session, id: string, raw: { [K in keyof RequestInput]?: unknown }): Promise<{ row: CourseRequestRow; repeated: boolean }> {
  const read = readRequest(raw);
  if ("problem" in read) throw new HiringError(read.problem.message);
  const { input } = read;
  const mine = await requests().find({ tenant_id: s.tenantId }, { order: "created_at", desc: true });
  const had = mine.find((r) => r.id === id);
  if (had) return { row: had, repeated: true };
  const open = mine.filter((r) => r.status === "new" || r.status === "planned");
  if (open.some((r) => topicKey(r.topic) === topicKey(input.topic))) throw new HiringError("You've already asked for this course. It's in your requests below.", 409);
  if (open.length >= OPEN_MAX) throw new HiringError(`You have ${OPEN_MAX} requests waiting. Ask again once we've answered some.`, 409);
  const at = new Date().toISOString();
  const row: CourseRequestRow = {
    id,
    tenant_id: s.tenantId,
    name: (s.name || s.email?.split("@")[0] || "Member").slice(0, 120),
    email: s.email ?? "",
    topic: input.topic,
    covers: input.covers,
    field: input.field ?? null,
    level: input.level ?? null,
    goal: input.goal ?? null,
    format: input.format ?? null,
    status: "new",
    course: null,
    created_at: at,
    updated_at: at,
  };
  await requests().insert(row);
  return { row, repeated: false };
}

/** A request in words, for the team's email. */
export function requestMessage(row: CourseRequestRow): string {
  const { topic, covers, ...choices } = shown(row);
  return [topic, covers, requestFacts(choices).join(" · ")].filter(Boolean).join("\n\n");
}

/** Every member's requests, Founding members' first and then newest first. Platform admins only: the route checks. */
export async function allRequests(): Promise<AdminRequest[]> {
  const rows = await requests().all({ order: "created_at", desc: true, limit: REQUESTS_LIMIT });
  const askers = new Map<string, Set<string>>();
  for (const r of rows) askers.set(topicKey(r.topic), (askers.get(topicKey(r.topic)) ?? new Set()).add(r.tenant_id));
  const founding = await foundingAmong(rows.map((r) => r.tenant_id));
  const first = [...rows.filter((r) => founding.has(r.tenant_id)), ...rows.filter((r) => !founding.has(r.tenant_id))];
  return first.map((r) => {
    const mine = shown(r);
    return { ...mine, founding: founding.has(r.tenant_id), name: r.name, email: r.email, askedBy: askers.get(topicKey(r.topic))!.size, similar: similarCourses(COURSES, mine).map((x) => x.course.title) };
  });
}

/** The field of each request still open, from the accounts that count; null when they chose none. Reads nothing a member typed. */
export async function openRequestFields(counts: (tenant: string) => boolean): Promise<(string | null)[]> {
  // The database answers at most 1,000 rows at a time, far more than are ever open at once.
  const rows = await requests().findIn("status", ["new", "planned"], {}, { columns: ["tenant_id", "field"], limit: 1000 });
  if (rows.length === 1000) console.warn("[skill-up] over 1,000 open course requests: the dashboard's count stops there");
  return rows.filter((r) => counts(r.tenant_id)).map((r) => r.field);
}

/** Where a request stands, and the course that answers it. Platform admins only: the route checks. Audited without its words or sender. */
export async function answerRequest(actor: string, id: string, status: RequestStatus, course: string | undefined): Promise<boolean> {
  if (status === "added" && !COURSES.some((c) => c.slug === course)) throw new HiringError("Choose the course that answers it.");
  const n = await requests().update({ id }, { status, course: status === "added" ? course! : null, updated_at: new Date().toISOString() });
  if (n) await (await import("../jobslake/core")).audit(actor, "course_request.answered", undefined, { id, status });
  return n > 0;
}

export async function exportCourseRequests(tenantId: string): Promise<unknown> {
  return (await requests().find({ tenant_id: tenantId })).map(shown);
}
export async function eraseCourseRequests(tenantId: string): Promise<void> {
  await requests().remove({ tenant_id: tenantId });
}
