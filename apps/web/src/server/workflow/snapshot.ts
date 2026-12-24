import type { AiFit } from "@/domain/jobs/aiFit";
import type { CareerDNA, Notification, ActivityItem } from "@/domain/career/types";
import { EMPTY_DNA } from "@/domain/career/types";
import type { LearnedSignal } from "@/domain/career/learning";
import type { CanonicalJob, JobMatch, JobQuality, JobSource } from "@/domain/jobs/types";
import type { Workflow, WorkflowRun, WorkflowSchedule } from "@/domain/workflow/types";
import type { AutomationPolicy } from "@/domain/automation/policy";
import { migratePolicy, POLICY_VERSION } from "@/domain/automation/policy";
import { JOB_SOURCES } from "@/domain/jobs/sources";
import { readClientState, readClientStateVersioned, writeClientState } from "@/server/clientState";

/**
 * A tenant's product state, loaded into memory so a scheduled run can execute on the server the way
 * the browser executes it against Zustand. Same documents, same shapes — the client and the cron are
 * two readers of one store, not two sources of truth.
 */
export interface CareerDoc {
  dna: CareerDNA;
  onboarded: boolean;
  activity: ActivityItem[];
  notifications: Notification[];
  /** "Not for me" learning signals (domain/career/learning.ts); read by the scheduled-run match stage too. */
  learnedSignals: LearnedSignal[];
  [key: string]: unknown;
}
export interface JobsDoc {
  sources: JobSource[];
  jobs: Record<string, CanonicalJob>;
  order: string[];
  matches: Record<string, JobMatch>;
  quality: Record<string, JobQuality>;
  saved: Record<string, string>;
  rejected: Record<string, string>;
  aiFits?: Record<string, AiFit>;
  [key: string]: unknown;
}
export interface WorkflowDoc {
  runs: Record<string, WorkflowRun>;
  workflows: Record<string, Workflow>;
  schedules: Record<string, WorkflowSchedule>;
  [key: string]: unknown;
}
export interface AutomationDoc {
  policy: AutomationPolicy;
  [key: string]: unknown;
}

/** Persist schema versions, mirroring each store's `persist(..., { version })`. Keep in step with the stores. */
export const PERSIST_VERSION = { career: 1, jobs: 2, workflow: 1, automation: POLICY_VERSION } as const;

/** The browser trims the catalog before persisting; the server must too, or documents grow without bound. */
const PERSISTED_CATALOG = 300;
const PERSISTED_DESCRIPTION = 1500;

export interface TenantSnapshot {
  tenantId: string;
  career: CareerDoc;
  jobs: JobsDoc;
  workflow: WorkflowDoc;
  automation: AutomationDoc;
  /** The documents as read (or last saved): what a save compares with, so what the person changed during the run is kept. */
  read: { career?: Partial<CareerDoc>; jobs?: Partial<JobsDoc>; workflow?: Partial<WorkflowDoc> };
}

export async function loadTenantSnapshot(tenantId: string): Promise<TenantSnapshot> {
  const [career, jobs, workflow, automation] = await Promise.all([
    readClientState<Partial<CareerDoc>>(tenantId, "wj.career"),
    readClientState<Partial<JobsDoc>>(tenantId, "wj.jobs"),
    readClientState<Partial<WorkflowDoc>>(tenantId, "wj.workflow"),
    readClientStateVersioned<Partial<AutomationDoc>>(tenantId, "wj.automation"),
  ]);
  return {
    tenantId,
    read: structuredClone({ career, jobs, workflow }),
    career: { dna: career?.dna ?? EMPTY_DNA, onboarded: career?.onboarded ?? false, activity: career?.activity ?? [], notifications: career?.notifications ?? [], learnedSignals: career?.learnedSignals ?? [], ...career } as CareerDoc,
    jobs: {
      // A tenant that has never opened the jobs page has no sources document yet; the defaults are what the client would use.
      sources: jobs?.sources?.length ? jobs.sources : JOB_SOURCES,
      jobs: jobs?.jobs ?? {},
      order: jobs?.order ?? [],
      matches: jobs?.matches ?? {},
      quality: jobs?.quality ?? {},
      saved: jobs?.saved ?? {},
      rejected: jobs?.rejected ?? {},
      ...jobs,
    } as JobsDoc,
    workflow: { runs: workflow?.runs ?? {}, workflows: workflow?.workflows ?? {}, schedules: workflow?.schedules ?? {}, ...workflow } as WorkflowDoc,
    // The same migration the browser applies, so a scheduled run never acts on an out-of-date policy.
    automation: { ...automation?.state, policy: migratePolicy(automation?.state.policy, automation?.version ?? POLICY_VERSION) } as AutomationDoc,
  };
}

/** Same trimming rule as the client's `partialize`, so a server write doesn't blow past the document size cap. */
export function trimJobsDoc(doc: JobsDoc): JobsDoc {
  const keep = new Set<string>(Object.keys(doc.saved));
  for (const id of [...doc.order].sort((a, b) => (doc.matches[b]?.score ?? 0) - (doc.matches[a]?.score ?? 0))) {
    if (keep.size >= PERSISTED_CATALOG) break;
    keep.add(id);
  }
  const order = doc.order.filter((id) => keep.has(id));
  const jobs: Record<string, CanonicalJob> = {};
  const matches: Record<string, JobMatch> = {};
  const quality: Record<string, JobQuality> = {};
  for (const id of order) {
    const j = doc.jobs[id];
    if (!j) continue;
    jobs[id] = j.description.length > PERSISTED_DESCRIPTION ? { ...j, description: `${j.description.slice(0, PERSISTED_DESCRIPTION).trimEnd()}…` } : j;
    if (doc.matches[id]) matches[id] = doc.matches[id];
    if (doc.quality[id]) quality[id] = doc.quality[id];
  }
  const aiFits = Object.fromEntries(order.filter((id) => doc.aiFits?.[id]).map((id) => [id, doc.aiFits![id]]));
  return { ...doc, order, jobs, matches, quality, aiFits };
}

export async function saveTenantDocs(snapshot: TenantSnapshot, which: { career?: boolean; jobs?: boolean; workflow?: boolean }): Promise<void> {
  const { tenantId, read } = snapshot;
  const docs = structuredClone({ career: snapshot.career, jobs: which.jobs ? trimJobsDoc(snapshot.jobs) : undefined, workflow: snapshot.workflow });
  await Promise.all([
    which.career && writeClientState<CareerDoc>(tenantId, "wj.career", PERSIST_VERSION.career, docs.career, { merge: true, base: read.career }).then(() => (read.career = docs.career)),
    docs.jobs && writeClientState<JobsDoc>(tenantId, "wj.jobs", PERSIST_VERSION.jobs, docs.jobs, { merge: true, base: read.jobs }).then(() => (read.jobs = docs.jobs)),
    which.workflow && writeClientState<WorkflowDoc>(tenantId, "wj.workflow", PERSIST_VERSION.workflow, docs.workflow, { merge: true, base: read.workflow }).then(() => (read.workflow = docs.workflow)),
  ]);
}
