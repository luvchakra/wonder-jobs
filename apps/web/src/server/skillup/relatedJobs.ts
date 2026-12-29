import { postingTooOld } from "@/domain/jobs/age";
import { validateOpportunity, type CanonicalOpportunity } from "@/domain/jobslake/protocol";
import { toCanonicalJob } from "@/domain/jobslake/wonderworks";
import { pickByTopic, type RelatedJob, type RelatedJobs } from "@/domain/skills/relatedJobs";
import { boardRef, closedRefs } from "@/server/jobs/origin";
import { SOURCE_FETCHERS } from "@/server/jobs/providers";
import { bannedCompanies, isBannedListing } from "@/server/jobslake/companies";
import { hiddenOpp } from "@/server/jobslake/core";
import { jobsLakeStore } from "@/server/jobslake/store";
import { hiddenListingIds } from "@/server/moderation";

/**
 * The jobs behind the slim rows of related jobs (domain/skills/relatedJobs.ts): out of the listings WorksLake already
 * holds, seen in the last week. No source is asked, no search is run, and nothing about a member goes in or comes out:
 * the answer is the same for everyone, so it is kept for hours (`/api/skill-up/related/jobs`). What Find never shows
 * (closed, too old, hidden, a banned company's) isn't here either. When the listings can't be read this throws, and the
 * last answer stays.
 */
const SEEN_DAYS = 7;
const TITLES = 6000;
/** Per subject: read in full, then kept once what may not be shown is out. */
const READ = 40;
const KEEP = 24;
const EMPLOYERS = "employers";
/** One-off projects people post there ("rewrite my CV"), not jobs a course leads to. */
const GIGS = "freelancer";

const text = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

export async function relatedJobs(now = Date.now()): Promise<RelatedJobs> {
  const store = jobsLakeStore();
  const listed = await store.listTitles({ sinceIso: new Date(now - SEEN_DAYS * 86_400_000).toISOString(), limit: TITLES, module: "jobs" });
  const picked = pickByTopic(listed.filter((j) => j.postedAt && !postingTooOld(j.postedAt, now)), READ);
  const ids = [...new Set([...picked.values()].flat().map((j) => j.id))];
  if (!ids.length) return {};
  const [found, banned, hidden] = await Promise.all([store.getOpportunities(ids, "jobs"), bannedCompanies(), hiddenListingIds("jobs")]);
  const valid = found.filter((o) => validateOpportunity(o).length === 0 && !isBannedListing(o, banned) && !hiddenOpp(o, hidden) && !o.sourceRecords.some((r) => r.legacySourceId === GIGS));
  const refs = valid.map((o) => boardRef(o.canonicalApplyUrl) ?? o.sourceRecords.map((r) => boardRef(r.url)).find(Boolean) ?? null);
  const [closed, open] = await Promise.all([closedRefs(refs.filter((r): r is string => !!r)), openHere(valid)]);
  const cards = new Map<string, RelatedJob>();
  valid.forEach((o, i) => {
    if (refs[i] && closed.has(refs[i]!)) return;
    const j = toCanonicalJob(o);
    if (isOwn(o) && !open.has(j.id)) return;
    const place = j.workMode === "remote" && !j.location ? "Remote" : j.location;
    cards.set(o.id, { id: j.id, title: text(j.title, 90), company: text(j.company, 50), place: /^not specified$/i.test(place) ? "" : text(place, 60), ...(j.country ? { country: j.country } : {}), ...(j.workMode === "remote" ? { remote: true as const } : {}) });
  });
  const out: RelatedJobs = {};
  for (const [topic, jobs] of picked) {
    // One employer's same job in ten cities is one job here.
    const seen = new Set<string>();
    const list = jobs.flatMap((j) => cards.get(j.id) ?? []).filter((c) => {
      const same = `${c.title}|${c.company}|${c.country ?? ""}`.toLowerCase();
      return !seen.has(same) && !!seen.add(same);
    });
    if (list.length) out[topic] = list.slice(0, KEEP);
  }
  return out;
}

const isOwn = (o: CanonicalOpportunity) => o.sourceRecords.some((r) => r.legacySourceId === EMPLOYERS);
/** Jobs companies posted on WonderWorks close there, without WorksLake hearing of it: those still open, read now. */
async function openHere(list: readonly CanonicalOpportunity[]): Promise<Set<string>> {
  if (!list.some(isOwn)) return new Set();
  return new Set((await SOURCE_FETCHERS[EMPLOYERS]!.fetch({ query: "", locations: [] })).map((j) => j.id));
}
