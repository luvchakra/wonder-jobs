import type { ModuleId } from "@/modules/registry";
import type { AccessStrategy, JobSourceDescriptor, SourceCategory, SourceStatus } from "@/domain/jobslake/protocol";
import type { JobType } from "@/domain/jobs/jobType";
import type { AtsPlatform } from "@/domain/jobslake/detect";
import type { PartnerAgreement, PartnerConnection, PartnerId } from "@/domain/jobslake/partners";
import type { FeedConfig, JsonApiConfig, McpConfig, StructuredConfig } from "./custom";

/** Scraper governance (spec §46). Without an established permission a scraper is DO_NOT_USE. */
export interface ScraperGovernance {
  permission: "granted_in_writing" | "terms_permit" | "not_established" | "denied";
  termsReviewed: boolean;
  robotsReviewed: boolean;
  crawlDelaySec: number;
  maxConcurrency: number;
  failureThreshold: number;
  retentionDays: number;
  attribution: string;
  canonicalSourceUrl: string;
  notes?: string;
}

export type SourceConfig =
  | { kind: "builtin" }
  | { kind: "ats_board"; platform: AtsPlatform; slug: string; company: string; domain?: string }
  | { kind: "json_api"; api: JsonApiConfig }
  | { kind: "feed"; feed: FeedConfig }
  | { kind: "structured"; page: StructuredConfig }
  | { kind: "mcp"; mcp: McpConfig }
  | { kind: "scraper"; governance: ScraperGovernance }
  /** A partner portal: nothing until the partnership hands over an endpoint and a credential. */
  | { kind: "partnership"; partner?: PartnerId; connection?: PartnerConnection };

export interface SourceLimits {
  timeoutMs: number;
  maxResults: number;
  /** Minimum minutes between refreshes WorksLake itself triggers. */
  refreshMinutes: number;
}

export const DEFAULT_LIMITS: SourceLimits = { timeoutMs: 12_000, maxResults: 150, refreshMinutes: 120 };

export interface TestCheck {
  label: string;
  ok: boolean;
  detail?: string;
}

export interface TestReport {
  at: string;
  ok: boolean;
  durationMs: number;
  checks: TestCheck[];
  discovered: number;
  valid: number;
  duplicates: number;
  sampleTitles: string[];
  error?: string;
  /** Nothing to test yet: its listings haven't loaded. What to do meanwhile, in place of "Test failed" (loading.ts). */
  waiting?: string;
}

/** A source as WorksLake manages it. Never contains a credential — only `secretRef`. */
export interface SourceRecord extends JobSourceDescriptor {
  category: SourceCategory;
  accessStrategy: AccessStrategy;
  status: SourceStatus;
  statusReason?: string;
  description: string;
  geography: string[];
  roleFamilies: string[];
  capabilities: string[];
  config: SourceConfig;
  secretRef?: string;
  limits: SourceLimits;
  /** The WonderWorks source id candidates toggle this under ("careers" for every ATS). */
  legacySourceId?: string;
  builtin: boolean;
  createdAt: string;
  updatedAt: string;
  activatedAt?: string;
  lastTest?: TestReport;
  /** Partnership sources only: who confirmed, at activation, that a signed agreement permits this use. */
  agreement?: PartnerAgreement;
  /** Charged per result: asked last, only to top up a thin search, within a monthly credit budget — and never for API keys. */
  paid?: boolean;
  /** Metered per request (a daily quota): asked once per search with its own words, not again with each broader phrasing. */
  onePhrasing?: boolean;
  /** Lists only these job types (a part-time or gig board): planned after the general sources unless the search asks for one of them. */
  jobTypes?: JobType[];
  /** The WonderWorks module whose dataset this source feeds (absent: "jobs"). A module's search asks only its own sources. */
  module?: ModuleId;
  /**
   * Reads the data gateway's collected listings in process, never an outside site. Gateway-fed: the jobs that collect
   * them store its listings in WorksLake and retire its cached answers (warm.ts).
   */
  liveRead?: boolean;
}

export interface AuditEvent {
  at: string;
  actor: string;
  action: string;
  sourceId?: string;
  detail?: Record<string, unknown>;
}

export interface StoredCredential {
  ref: string;
  ciphertext: string;
  masked: string;
  createdAt: string;
  replacedAt?: string;
}
