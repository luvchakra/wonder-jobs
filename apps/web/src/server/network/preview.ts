/**
 * What a post's attached listing looks like in the feed (owner, 2026-11-21: "instead of showing just one line of linked
 * post, make it richer, show more content"): the listing as its public page shows it now (title, its facts, the start
 * of its description and its preview image). Only public listing pages, read the same way that page reads them; nothing
 * from anyone's account.
 */
import { shareFacts } from "@/domain/jobs/share";
import { distinctText, excerpt } from "@/wonderworks/listing/share";
import { lookupJobs } from "../jobs/recover";
import { sharedListing } from "../share/listing";
import { viewPortfolio } from "../portfolio/portfolio";
import { communityCard } from "./communities";

export interface ListingPreview {
  page: string;
  module: string;
  title: string;
  /** Who it's from (a company, school or seller), when the listing names one. */
  by?: string;
  facts: string;
  summary: string;
  /** The listing's preview image (its public page's card); none for a community. */
  image: string;
}

/** A community's page in the app: what a post sharing a community carries (owner, 2026-11-23). */
export const COMMUNITY_PAGE = /^\/app\/network\/communities\/(cm_[A-Za-z0-9_-]{6,40})$/;

/** A portfolio's public page: what a post sharing one carries (owner, 2026-12-23). */
export const PORTFOLIO_PAGE = /^\/p\/([a-z0-9-]{3,40})$/;

const JOB = /^\/j\/([A-Za-z0-9_.~%-]{1,160})$/;
const LISTING = /^\/s\/([a-z]{2,20})\/([A-Za-z0-9_.~%-]{1,160})$/;

export async function listingPreview(page: string): Promise<ListingPreview | null> {
  const cm = COMMUNITY_PAGE.exec(page);
  if (cm) {
    const c = await communityCard(cm[1]).catch(() => null);
    if (!c) return null;
    const facts = [c.visibility === "private" ? "Private" : "Public", `${c.members} member${c.members === 1 ? "" : "s"}`, ...(c.visibility === "public" ? [`${c.discussions} discussion${c.discussions === 1 ? "" : "s"}`] : [])];
    return { page, module: c.module, title: c.name, by: "Community", facts: facts.join(" · "), summary: excerpt(c.about, 280), image: "" };
  }
  const p = PORTFOLIO_PAGE.exec(page);
  if (p) {
    // As someone not signed in sees it, so a page for fewer people gives nothing away here.
    const v = await viewPortfolio(p[1], null).catch(() => null);
    if (v?.state !== "open") return null;
    const about = v.content.sections.find((s) => s.id === "about")?.text;
    return { page, module: "", title: v.content.name, by: "Portfolio", facts: v.content.headline, summary: excerpt(about, 280), image: `${page}/opengraph-image` };
  }
  const j = JOB.exec(page);
  if (j) {
    const [job] = await lookupJobs([decodeURIComponent(j[1])]).catch(() => []);
    if (!job) return null;
    return { page, module: "jobs", title: job.title, by: job.company || undefined, facts: shareFacts(job), summary: excerpt(distinctText(job.title, job.description), 280), image: `${page}/opengraph-image` };
  }
  const s = LISTING.exec(page);
  if (!s) return null;
  const l = await sharedListing(s[1], s[2]).catch(() => null);
  if (!l) return null;
  const facts = (l.facts ?? []).filter((f): f is string => typeof f === "string" && !!f);
  return { page, module: l.module, title: l.title, facts: facts.slice(0, 4).join(" · "), summary: excerpt(distinctText(l.title, l.details), 280), image: `${page}/opengraph-image` };
}
