import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
vi.mock("@/server/notifications/deliver", () => ({ deliver: vi.fn(async () => ({ pushed: 0, emailed: false })) }));
const worksLake = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock("@/server/jobslake/core", async (orig) => ({ ...(await orig<typeof import("@/server/jobslake/core")>()), search: (...a: unknown[]) => worksLake.run(...a) }));

import type { CanonicalOpportunity } from "@/domain/jobslake/protocol";
import type { Session } from "@/server/auth";
import { resetTablesForTests } from "@/server/db/table";
import { __MemoryStore, __setJobsLakeStore } from "@/server/jobslake/store";
import * as H from "@/server/hiring";
import { applyToScholarship, decideScholarship, myScholarshipApplication, myScholarshipApplications, orgScholarshipApplications, saveScholarship, setScholarshipStatus, withdrawScholarship } from "./applications";
import { outside, searchScholarships, termsFromAttributes } from "./search";
import { NO_PROVIDER, rawFromHackerEarth, rawFromDevfolio, providerFromTitle, rawFromFeedItem, statedDeadline, devpostEnd, GRANTS_GOV_NOTICE, rawFromDevpost, rawFromGrants, fetchKaggle, rawFromClist, rawFromKaggle, rawFromSedia, rawFromSimplerGrant, rawFromUnstop, rawFromCodeChef, rawFromCodeforces, rawFromLeetCode, rawFromCtftime, rawFromEvalAi, rawFromZindi, rawFromHackClub, rawFromHackerRank, keepFeedItem, SCHOLARSHIP_SOURCES, scholarshipSourceAvailable, unstopLevels, usDate, WONDERSTAR_SCHOLARSHIPS } from "./sources";

const owner: Session = { userId: "u-org", tenantId: "u-org", email: "team@foundation.test" };
const student: Session = { userId: "u-stu", tenantId: "u-stu", email: "asha@student.test" };
const other: Session = { userId: "u-oth", tenantId: "u-oth", email: "ravi@student.test" };
const GATEWAY = "works_gateway_scholarships";
const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const posting = {
  kind: "scholarship",
  title: "Merit scholarship for engineering students",
  description: "A yearly award for first-year engineering students from families with modest incomes.",
  levels: ["ug"],
  deadline: future(30),
  officialUrl: "https://foundation.example.org/merit",
  currency: "INR",
  providerType: "foundation",
  awardAmount: 50000,
  awardPeriod: "per_year",
  questions: [{ id: "why", text: "Why do you need this scholarship?", required: true }],
  noFee: true,
};
const profile = { level: "ug", field: "Mechanical engineering", institution: "COEP", region: "Maharashtra, India", sensitiveConsent: true, incomeBand: 300000, gender: "female", category: "OBC" };

const opp = (over: Partial<CanonicalOpportunity> = {}): CanonicalOpportunity =>
  ({
    id: "opp_1", title: "STEM scholarship for undergraduate women", description: "Open to undergraduate students in engineering.", employer: { name: "Example Trust", domain: "trust.example.org" }, locations: ["India"], workplaceType: "onsite", skills: [],
    canonicalApplyUrl: "https://trust.example.org/apply", postedAt: "2026-10-30T00:00:00Z", sourceRecords: [{ sourceId: GATEWAY, sourceName: "Partner: Example Trust", sourceJobId: "t1", canonical: true }],
    attributes: { deadline: future(10), award: 25000, currency: "INR", levels: "ug", documents: "Marksheet; Income certificate" },
    ...over,
  }) as unknown as CanonicalOpportunity;

beforeEach(() => {
  resetTablesForTests();
  __setJobsLakeStore(new __MemoryStore());
  worksLake.run.mockReset();
});
afterEach(() => __setJobsLakeStore(undefined));

describe("its own WorksLake dataset", () => {
  it("every built-in source is the Scholarships module's, never Jobs'", () => {
    expect(new Set(SCHOLARSHIP_SOURCES.map((s) => s.module))).toEqual(new Set(["scholarships"]));
    expect(SCHOLARSHIP_SOURCES.map((s) => s.id)).toEqual([WONDERSTAR_SCHOLARSHIPS, "schol_grants_gov", "schol_devpost", "schol_unstop", "schol_eu_msca", "schol_opportunity_desk", "schol_scholars4dev", "schol_devfolio", "schol_opportunities_for_africans", "schol_mladiinfo", "schol_hackerearth", "schol_kaggle", "schol_simpler_grants", "schol_clist", "schol_scholarships_corner", "schol_scholarship_union", "schol_scholarship_region", "schol_oya", "schol_opportunities_corners", "schol_youth_opportunities_hub", "schol_scholarships_in_india", "schol_codechef", "schol_codeforces", "schol_leetcode", "schol_ctftime", "schol_evalai", "schol_zindi", "schol_hack_club", "schol_hackerrank"]);
  });

  it("sources whose terms aren't confirmed say what's pending; Kaggle needs its key", () => {
    for (const id of ["schol_devpost", "schol_unstop", "schol_eu_msca", "schol_opportunity_desk", "schol_scholars4dev", "schol_opportunities_for_africans", "schol_mladiinfo", "schol_hackerearth", "schol_devfolio", "schol_scholarships_corner", "schol_scholarship_union", "schol_scholarship_region", "schol_oya", "schol_opportunities_corners", "schol_youth_opportunities_hub", "schol_scholarships_in_india", "schol_codechef", "schol_codeforces", "schol_leetcode", "schol_ctftime", "schol_evalai", "schol_zindi", "schol_hack_club", "schol_hackerrank"]) expect(SCHOLARSHIP_SOURCES.find((s) => s.id === id)?.statusReason).toMatch(/^terms pending: /);
    expect(scholarshipSourceAvailable(SCHOLARSHIP_SOURCES.find((s) => s.id === "schol_kaggle")!)).toBe(false);
  });

  it("searches with module 'scholarships', and an empty query is allowed", async () => {
    worksLake.run.mockResolvedValue({ response: { results: [], sources: [] }, plan: { skipped: [] } });
    await searchScholarships({ query: "", places: [] });
    expect(worksLake.run.mock.calls[0][0]).toMatchObject({ module: "scholarships", query: { text: "" } });
  });

  it("is worldwide: a place is never applied (owner, 2026-11-01)", async () => {
    worksLake.run.mockResolvedValue({ response: { results: [], sources: [] }, plan: { skipped: [] } });
    const r = await searchScholarships({ query: "engineering", places: ["Pune"] });
    expect(worksLake.run.mock.calls[0][0].query.locations).toEqual([]);
    expect(r.searched.places).toEqual([]);
  });
});

describe("outside listings", () => {
  it("carry only what their source states", () => {
    expect(outside(opp())).toMatchObject({ origin: "outside", company: "Example Trust", companyDomain: "trust.example.org", applyUrl: "https://trust.example.org/apply", terms: { kind: "scholarship", awardAmount: 25000, levels: ["ug"], documents: ["Marksheet", "Income certificate"], officialUrl: "https://trust.example.org/apply" } });
    expect(termsFromAttributes(opp({ title: "Live data project", description: "Six-week project with a mentor.", attributes: { kind: "project", stipend: "5,000" } } as never))).toMatchObject({ kind: "project", stipend: 5000 });
  });

  it("read a deadline as a scholarship page prints it (WeMakeScholars, Scholarships360), and drop one that has passed", () => {
    const at = (deadline: string) => termsFromAttributes(opp({ attributes: { kind: "scholarship", deadline } } as never)).deadline;
    expect(at("18 Jan, 2027")).toBe("2027-01-18");
    expect(at("March 21, 2027")).toBe("2027-03-21");
    expect(at("2027-02-01T00:00:00Z")).toBe("2027-02-01");
    expect(at("Expired")).toBeUndefined();
    expect(outside(opp({ attributes: { kind: "scholarship", deadline: "29 Jul, 2016", officialUrl: "https://trust.example.org/apply" } } as never), "2026-11-29")).toBeNull();
  });

  it("drop one past its deadline, one that mentions a fee to apply, and one without an official https link", () => {
    expect(outside(opp({ attributes: { deadline: "2020-01-01" } } as never))).toBeNull();
    expect(outside(opp({ description: "Registration fee of ₹500 applies." }))).toBeNull();
    expect(outside(opp({ canonicalApplyUrl: "http://trust.example.org/apply", attributes: {} } as never))).toBeNull();
    expect(outside(opp({ description: "There is no application fee." }))).not.toBeNull();
  });

  it("Grants.gov: only ones for students, with its notice and official page", () => {
    expect(usDate("05/01/2028")).toBe("2028-05-01");
    const hit = { id: "362034", number: "NOAA-1", title: "Marine Education and Training Mini-Grant Program", agency: "NOAA", openDate: "10/01/2026", closeDate: "05/01/2028", oppStatus: "posted" };
    expect(rawFromGrants(hit)).toMatchObject({ applyUrl: "https://www.grants.gov/search-results-detail/362034", attributes: { deadline: "2028-05-01", notice: GRANTS_GOV_NOTICE, currency: "USD" } });
    expect(rawFromGrants({ ...hit, title: "Annual Program Statement for Fiscal Year 2025" })).toBeNull();
  });
});

describe("Devpost, Unstop, EU fellowships and Kaggle map only what they state", () => {
  it("Devpost: an open hackathon is a project, ending on its submission deadline", () => {
    expect(devpostEnd("Oct 01 - Nov 12, 2026")).toBe("2026-11-12");
    expect(devpostEnd("Dec 15, 2026 - Jan 10, 2027")).toBe("2027-01-10");
    expect(devpostEnd("Ongoing")).toBeUndefined();
    const raw = rawFromDevpost({ id: 1, title: "AI Hackathon", url: "https://ai.devpost.com/", organization_name: "PayPal", submission_period_dates: "Oct 01 - Nov 12, 2026", prize_amount: "$<span>67,500</span>", themes: [{ name: "Web" }], displayed_location: { location: "Online" }, open_state: "open" });
    expect(raw).toMatchObject({ company: "PayPal", remote: true, applyUrl: "https://ai.devpost.com/", attributes: { kind: "project", deadline: "2026-11-12", officialUrl: "https://ai.devpost.com/" } });
    expect(raw!.description).toContain("Prizes: $67,500.");
    expect(rawFromDevpost({ id: 2, title: "Old", url: "https://x.devpost.com/", open_state: "ended" })).toBeNull();
  });

  it("Unstop: paid or closed listings are left out; its eligibility filters give the levels", () => {
    const o = { id: 9, title: "Merit scholarship", type: "scholarships", seo_url: "https://unstop.com/scholarships/merit-9", isPaid: false, status: "LIVE", regn_open: 1, region: "online", organisation: { name: "Trust" }, filters: [{ name: "College Students", type: "eligible" }, { name: "School Students", type: "eligible" }], regnRequirements: { end_regn_dt: "2026-11-13T18:00:00+05:30" } };
    expect(rawFromUnstop(o)).toMatchObject({ company: "Trust", attributes: { kind: "scholarship", deadline: "2026-11-13", levels: "school;ug", region: "India" } });
    expect(rawFromUnstop({ ...o, isPaid: true })).toBeNull();
    expect(rawFromUnstop({ ...o, regn_open: 0 })).toBeNull();
    expect(rawFromUnstop({ ...o, type: "hackathons" })!.attributes).toMatchObject({ kind: "project" });
    expect(unstopLevels([{ name: "Postgraduate", type: "eligible" }, { name: "PhD Scholars", type: "eligible" }])).toBe("pg;phd");
  });

  it("EU: only fellowship calls, linked to the call's official page", () => {
    expect(rawFromSedia({ url: "x", metadata: { title: ["MSCA Postdoctoral Fellowships 2027"], identifier: ["HORIZON-MSCA-2027-PF-01-01"], deadlineDate: ["2027-09-08T00:00:00.000+0000"] } })).toMatchObject({ applyUrl: "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/HORIZON-MSCA-2027-PF-01-01", attributes: { deadline: "2027-09-08", levels: "phd" } });
    expect(rawFromSedia({ url: "x", metadata: { title: ["Doctoral Networks 2027"], identifier: ["HORIZON-MSCA-2027-DN-01-01"] } })).toBeNull();
  });

  it("scholarship blogs' RSS: one post, one opportunity, its stated deadline; round-ups are left out", () => {
    expect(statedDeadline("Deadline: December 14, 2026 Applications are open")).toBe("2026-12-14");
    expect(statedDeadline("Deadline:  15 Jan 2027 (annual)")).toBe("2027-01-15");
    expect(statedDeadline("Deadline: Unspecified")).toBeUndefined();
    expect(providerFromTitle("Mastercard Foundation Scholars Program at American University of Cairo (AUC) Spring 2027", "Feed")).toBe("American University of Cairo (AUC)");
    expect(providerFromTitle("SMART Scholarship-for-Service Program 2027", NO_PROVIDER)).toBe(NO_PROVIDER);
    const item = (title: string) => `<item><title>${title}</title><link>https://opportunitydesk.org/2026/10/30/x/</link><pubDate>Thu, 30 Oct 2026 10:00:00 +0000</pubDate><description><![CDATA[Deadline: December 14, 2026 Applications are open.]]></description></item>`;
    expect(rawFromFeedItem(item("Mastercard Foundation Scholars Program at Sciences Po 2027 (Fully-funded)"))).toMatchObject({ company: "Sciences Po", applyUrl: "https://opportunitydesk.org/2026/10/30/x/", attributes: { kind: "scholarship", deadline: "2026-12-14" } });
    for (const t of ["10+ Scholarships in Canada for International Students", "Top 20 Excellence Scholarships", "Fully Funded Scholarships for International Students"]) expect(rawFromFeedItem(item(t)), t).toBeNull();
  });

  it("feeds' wider deadline wording, and each feed's own filters (2026-11-29)", () => {
    expect(statedDeadline("The deadline is December 2, 2026 for all applicants")).toBe("2026-12-02");
    expect(statedDeadline("Deadline: The last date to apply is January 8, 2027, at 12:00 PM")).toBe("2027-01-08");
    expect(statedDeadline("Closing date: 1st December 2026 What you will do")).toBe("2026-12-01");
    expect(statedDeadline("deadline of 15 February of the subsequent year")).toBeUndefined();
    const item = (cat: string, title: string, days: number, body = "Applications are open.") => `<item><title>${title}</title><link>https://example.org/${days}/</link><pubDate>${new Date(Date.now() - days * 86_400_000).toUTCString()}</pubDate><category><![CDATA[${cat}]]></category><description><![CDATA[${body}]]></description></item>`;
    const feed = { keep: /scholarship|fellowship/i, skipTitle: /\binternships?\b/i, maxAgeDays: 45 };
    const check = (it: string) => keepFeedItem(feed, it, rawFromFeedItem(it)!);
    expect(check(item("Masters Scholarships", "QECS Scholarship 2027", 3))).toBe(true);
    expect(check(item("Internships", "NIPCO Graduate Trainee Program", 3))).toBe(false);
    expect(check(item("Scholarships in USA", "IPAM RIPS Internship 2027", 3))).toBe(false);
    expect(check(item("PhD Scholarships", "Old undated PhD Scholarship", 90))).toBe(false);
    expect(check(item("PhD Scholarships", "Old PhD Scholarship with a deadline", 90, `Deadline: ${new Date(Date.now() + 20 * 86_400_000).toUTCString().slice(5, 16)}`))).toBe(true);
  });

  it("contests and challenges: each closes on its stated day, links to its own page, and a past or restricted one is left out", () => {
    const today = "2026-11-29";
    expect(rawFromCodeChef({ contest_code: "START267", contest_name: "Starters 267", contest_start_date_iso: "2026-12-02T20:00:00+05:30", contest_end_date_iso: "2026-12-02T22:00:00+05:30", contest_duration: "120" }, false, today)).toMatchObject({ company: "CodeChef", applyUrl: "https://www.codechef.com/START267", attributes: { kind: "project", deadline: "2026-12-02", region: "India" } });
    expect(rawFromCodeChef({ contest_code: "START200", contest_name: "Starters 200", contest_start_date_iso: "2026-01-02T20:00:00+05:30" }, false, today)).toBeNull();
    expect(rawFromCodeforces({ id: 2293, name: "Educational Round 197", phase: "BEFORE", startTimeSeconds: Date.parse("2026-12-14T14:35:00Z") / 1000, durationSeconds: 7200 }, today)).toMatchObject({ applyUrl: "https://codeforces.com/contests/2293", attributes: { deadline: "2026-12-14" } });
    expect(rawFromCodeforces({ id: 1, name: "Done", phase: "FINISHED", startTimeSeconds: 1 }, today)).toBeNull();
    expect(rawFromLeetCode({ title: "Weekly Contest 530", titleSlug: "weekly-contest-530", startTime: Date.parse("2026-11-29T02:30:00Z") / 1000 }, today)).toMatchObject({ applyUrl: "https://leetcode.com/contest/weekly-contest-530/" });
    const ctf = { id: 3518, title: "TUCTF 2026", start: "2026-12-04T23:00:00+00:00", ctftime_url: "https://ctftime.org/event/3518/", restrictions: "Open", format: "Jeopardy", organizers: [{ name: "ascii overflow" }] };
    expect(rawFromCtftime(ctf, today)).toMatchObject({ company: "ascii overflow", applyUrl: "https://ctftime.org/event/3518/", attributes: { deadline: "2026-12-04", fields: "Cybersecurity" } });
    expect(rawFromCtftime({ ...ctf, restrictions: "Prequalified" }, today)).toBeNull();
    expect(rawFromCtftime({ ...ctf, restrictions: "Academic" }, today)!.attributes).toMatchObject({ levels: "ug;pg" });
    expect(rawFromEvalAi({ id: 2742, title: "G2F Challenge", end_date: "2027-01-16T04:59:59Z", creator: { team_name: "G2F_GxE" } }, today)).toMatchObject({ company: "G2F_GxE", applyUrl: "https://eval.ai/web/challenges/challenge-page/2742/overview", attributes: { deadline: "2027-01-16" } });
    const z = { id: "ai-agents-for-ran-challenge", title: "AI Agents for RAN Challenge", end_time: "2027-02-05T00:00:00.000Z", open: true, reward: "€30 000 EUR", organization: "ITU" };
    expect(rawFromZindi(z, today)).toMatchObject({ company: "ITU", applyUrl: "https://zindi.africa/competitions/ai-agents-for-ran-challenge" });
    expect(rawFromZindi({ ...z, secret_code_required: true }, today)).toBeNull();
    expect(rawFromZindi({ ...z, open: false }, today)).toBeNull();
    const hc = { id: "pmyIlv", name: "Earth Hacks 2027", website: "https://earthhacks.dev", start: "2027-01-23T17:00:00.000Z", city: "San Francisco", state: "California", country: "United States", virtual: false };
    expect(rawFromHackClub(hc, today)).toMatchObject({ company: NO_PROVIDER, location: "San Francisco, California, United States", remote: false, applyUrl: "https://earthhacks.dev/", attributes: { deadline: "2027-01-23", levels: "school;ug" } });
    expect(rawFromHackClub({ ...hc, website: "http://earthhacks.dev" }, today)).toBeNull();
    expect(rawFromHackerRank({ slug: "rl-gym-dec-26", name: "RL Gym Hackathon", epoch_starttime: 1796445000, epoch_endtime: 1797597000, description: "Please provide a short description of your contest" }, today)).toMatchObject({ company: "HackerRank", attributes: { deadline: "2026-12-18" } });
    expect(rawFromHackerRank({ slug: "hack-the-interview-vi", name: "Old", epoch_endtime: 1596427200 }, today)).toBeNull();
  });

  it("Devfolio: an open Indian hackathon is a project, closing when registration ends; a private one is left out", () => {
    const h = { name: "DevNexus 2.0", slug: "devnexus2", city: "Kolkata", country: "India", is_online: false, starts_at: "2026-11-27T18:30:00+00:00", ends_at: "2026-11-28T18:30:00+00:00", themes: [{ name: "Web3" }], hackathon_setting: { reg_ends_at: "2026-11-20T18:30:00+00:00", subdomain: "devnexus2" } };
    expect(rawFromDevfolio(h)).toMatchObject({ location: "Kolkata, India", applyUrl: "https://devnexus2.devfolio.co/", attributes: { kind: "project", deadline: "2026-11-20", region: "India" } });
    expect(rawFromDevfolio({ ...h, private: true })).toBeNull();
  });

  it("a listing whose source names no provider shows none — never the source's name (owner, 2026-11-02)", () => {
    const item = `<item><title>SMART Scholarship-for-Service Program 2027</title><link>https://opportunitydesk.org/2026/10/30/smart/</link><description><![CDATA[Deadline: December 4, 2026]]></description></item>`;
    expect(rawFromFeedItem(item)!.company).toBe(NO_PROVIDER);
    const unspecified = `<item><title>WAAW Foundation Scholarship 2027</title><link>https://opportunitydesk.org/2026/10/30/waaw/</link><description><![CDATA[Deadline: Unspecified Applications are open for the WAAW Foundation Scholarship 2027.]]></description></item>`;
    expect(rawFromFeedItem(unspecified)!.description).toBe("Applications are open for the WAAW Foundation Scholarship 2027.");
    expect(rawFromFeedItem(item)!.description).toBe("");
    expect(rawFromDevfolio({ name: "DevNexus 2.0", slug: "devnexus2", hackathon_setting: { subdomain: "devnexus2" } })!.company).toBe(NO_PROVIDER);
    expect(rawFromDevfolio({ name: "DevNexus 2.0", slug: "devnexus2", hosted_by: { name: "IEM Kolkata" } })!.company).toBe("IEM Kolkata");
    expect(rawFromDevpost({ id: 5, title: "Hack", url: "https://hack.devpost.com/", open_state: "open" })!.company).toBe(NO_PROVIDER);
    const l = outside(opp({ employer: { name: NO_PROVIDER } } as never))!;
    expect(l.company).toBe("");
    expect(l.sourceName).toBe("Partner: Example Trust");
  });

  it("HackerEarth: an ongoing or upcoming challenge is an online project closing when submissions end", () => {
    const h = { title: "IBM Z Day", url: "https://www.hackerearth.com/challenges/hackathon/ibm-z-day/", status: "ONGOING", college: true, end_date: "Nov 18, 2026", challenge_type: "Monthly Challenges" };
    expect(rawFromHackerEarth(h)).toMatchObject({ company: NO_PROVIDER, remote: true, attributes: { kind: "project", deadline: "2026-11-18", levels: "ug;pg", officialUrl: h.url } });
    expect(rawFromHackerEarth({ ...h, status: "ENDED" })).toBeNull();
  });

  it("Kaggle: the new API token is sent as Bearer, the older username + key as Basic", async () => {
    const kaggle = SCHOLARSHIP_SOURCES.find((s) => s.id === "schol_kaggle")!;
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      vi.stubEnv("KAGGLE_API_TOKEN", "KGAT_test");
      expect(scholarshipSourceAvailable(kaggle)).toBe(true);
      await fetchKaggle({ query: "bearer", locations: [] });
      vi.stubEnv("KAGGLE_API_TOKEN", "");
      expect(scholarshipSourceAvailable(kaggle)).toBe(false);
      vi.stubEnv("KAGGLE_USERNAME", "u");
      vi.stubEnv("KAGGLE_KEY", "k");
      expect(scholarshipSourceAvailable(kaggle)).toBe(true);
      await fetchKaggle({ query: "basic", locations: [] });
      const auth = (fetchMock.mock.calls as unknown as [string, RequestInit][]).map(([, init]) => (init.headers as Record<string, string>).authorization);
      expect(auth).toEqual(["Bearer KGAT_test", `Basic ${Buffer.from("u:k").toString("base64")}`]);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it("Simpler.Grants.gov and clist.by need their keys; clist's terms are pending", () => {
    const of = (id: string) => SCHOLARSHIP_SOURCES.find((s) => s.id === id)!;
    expect(scholarshipSourceAvailable(of("schol_simpler_grants"))).toBe(false);
    expect(scholarshipSourceAvailable(of("schol_clist"))).toBe(false);
    expect(of("schol_clist").statusReason).toMatch(/^terms pending: /);
    try {
      vi.stubEnv("SIMPLER_GRANTS_API_KEY", "sg");
      vi.stubEnv("CLIST_USERNAME", "u");
      expect(scholarshipSourceAvailable(of("schol_simpler_grants"))).toBe(true);
      expect(scholarshipSourceAvailable(of("schol_clist"))).toBe(false);
      vi.stubEnv("CLIST_API_KEY", "k");
      expect(scholarshipSourceAvailable(of("schol_clist"))).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("Simpler.Grants.gov: a grant for students keeps its agency, summary and close date; others are left out", () => {
    const g = { opportunity_id: "3f2c-uuid", opportunity_number: "NSF-27-501", opportunity_title: "Graduate Research Fellowship Program", opportunity_status: "posted", agency_name: "U.S. National Science Foundation", summary: { summary_description: "<p>Supports outstanding graduate&nbsp;students.</p>", applicant_eligibility_description: "US citizens", close_date: "2030-10-15", post_date: "2026-08-01", award_ceiling: 37000 } };
    const r = rawFromSimplerGrant(g)!;
    expect(r).toMatchObject({ company: "U.S. National Science Foundation", applyUrl: "https://simpler.grants.gov/opportunity/3f2c-uuid", postedAt: "2026-08-01T00:00:00.000Z", attributes: { kind: "scholarship", deadline: "2030-10-15", currency: "USD", officialUrl: "https://simpler.grants.gov/opportunity/3f2c-uuid" } });
    expect(r.description).toContain("Supports outstanding graduate students.");
    expect(r.description).toContain("Award ceiling: US$37,000.");
    expect(rawFromSimplerGrant({ ...g, opportunity_title: "Highway bridge repair", summary: { summary_description: "Road works" } })).toBeNull();
    expect(rawFromSimplerGrant({ ...g, opportunity_status: "forecasted", summary: { forecasted_close_date: "2031-01-01" } })!.attributes).toMatchObject({ deadline: "2031-01-01" });
  });

  it("clist.by: an upcoming contest is an online project closing at its start, on its own page; past or non-https ones are left out", () => {
    const k = { id: 7, event: "Codeforces Round 999 (Div. 2)", host: "codeforces.com", start: "2030-03-01T14:35:00", end: "2030-03-01T16:35:00", duration: 7200, href: "https://codeforces.com/contests/2099" };
    expect(rawFromClist(k, "2030-02-01")).toMatchObject({ company: "codeforces.com", remote: true, applyUrl: "https://codeforces.com/contests/2099", attributes: { kind: "project", deadline: "2030-03-01", officialUrl: "https://codeforces.com/contests/2099" } });
    expect(rawFromClist(k, "2030-02-01")!.description).toContain("runs 2 h");
    expect(rawFromClist(k, "2030-03-02")).toBeNull();
    expect(rawFromClist({ ...k, href: "http://codeforces.com/contests/2099" }, "2030-02-01")).toBeNull();
  });

  it("Kaggle: a competition is an online project with its deadline", () => {
    expect(rawFromKaggle({ id: 3, ref: "titanic", title: "Titanic", deadline: "2030-01-07T23:59:00Z", reward: "Knowledge" })).toMatchObject({ applyUrl: "https://www.kaggle.com/competitions/titanic", remote: true, attributes: { kind: "project", deadline: "2030-01-07" } });
  });
});

describe("posted on WonderWorks, applied to on the student's own press", () => {
  async function openOne() {
    const { org } = await H.createWorkspace(owner, { name: "Example Foundation" });
    await expect(saveScholarship(owner, org.id, { ...posting, description: `${posting.description} Application fee: ₹200.` })).rejects.toThrow(/fee/);
    const p = await saveScholarship(owner, org.id, posting);
    await setScholarshipStatus(owner, org.id, p.id, "open");
    return { org, p };
  }

  it("lists an open one in Find with its own terms and questions", async () => {
    const { p } = await openOne();
    const own = opp({ id: "opp_own", sourceRecords: [{ sourceId: WONDERSTAR_SCHOLARSHIPS, sourceName: "WonderWorks organisations", sourceJobId: p.id }] as never });
    worksLake.run.mockResolvedValue({ response: { results: [own, opp()], sources: [{ sourceId: WONDERSTAR_SCHOLARSHIPS, sourceName: "WonderWorks organisations", outcome: "ok" }, { sourceId: GATEWAY, sourceName: "Partner: Example Trust", outcome: "ok" }] }, plan: { skipped: [] } });
    const r = await searchScholarships({ query: "engineering", places: [] });
    expect(r.results.map((x) => x.id)).toEqual([`ws_${p.id}`, "opp_1"]);
    expect(r.results[0]).toMatchObject({ origin: "wonderstar", company: "Example Foundation", terms: { awardAmount: 50000 }, questions: [{ id: "why", required: true }] });
    expect(r.sources.map((s) => [s.id, s.count])).toEqual([[WONDERSTAR_SCHOLARSHIPS, 1], [GATEWAY, 1]]);
  });

  it("asks first without a saved policy (fails closed), needs required answers, and sends sensitive fields only when shared", async () => {
    const { org, p } = await openOne();
    const base = { postingId: p.id, name: "Asha", profile, consent: true as const };
    await expect(applyToScholarship(student, base)).rejects.toThrow(/press Send/);
    await expect(applyToScholarship(student, { ...base, confirmed: true })).rejects.toThrow(/Answer: Why/);
    await expect(applyToScholarship(student, { ...base, confirmed: true, answers: { why: "To pay fees" }, profile: { ...profile, level: "pg" } })).rejects.toThrow(/Undergraduate/);
    const out = await applyToScholarship(student, { ...base, confirmed: true, answers: { why: "To pay my college fees." } });
    await expect(applyToScholarship(student, { ...base, confirmed: true, answers: { why: "again" } })).rejects.toThrow(/already applied/);
    const [seen] = await orgScholarshipApplications(owner, org.id);
    expect(seen).toMatchObject({ name: "Asha", answers: [{ question: "Why do you need this scholarship?", answer: "To pay my college fees." }] });
    expect(seen.profile).not.toHaveProperty("incomeBand");
    expect(seen.profile).not.toHaveProperty("gender");

    await applyToScholarship(other, { ...base, confirmed: true, shareSensitive: true, answers: { why: "Need" }, profile: { ...profile, field: "Civil engineering" } });
    const shared = (await orgScholarshipApplications(owner, org.id)).find((a) => a.email === "ravi@student.test")!;
    expect(shared.profile).toMatchObject({ incomeBand: 300000, gender: "female", category: "OBC" });

    // Each student sees only their own.
    expect((await myScholarshipApplications(student)).map((a) => a.id)).toEqual([out.id]);
    await expect(myScholarshipApplication(other, out.id)).rejects.toThrow(/isn't yours/);
  });

  it("moves through Shortlisted → Awarded / Selected → Completed; withdraw only while open", async () => {
    const { org, p } = await openOne();
    const a = await applyToScholarship(student, { postingId: p.id, name: "Asha", profile, consent: true, confirmed: true, answers: { why: "Need" } });
    await expect(decideScholarship(owner, org.id, a.id, "done")).rejects.toThrow(/can't move/);
    await decideScholarship(owner, org.id, a.id, "shortlisted");
    await decideScholarship(owner, org.id, a.id, "accepted");
    await expect(withdrawScholarship(student, a.id)).rejects.toThrow(/awarded/i);
    await decideScholarship(owner, org.id, a.id, "done");
    const mine = await myScholarshipApplication(student, a.id);
    expect(mine.status).toBe("done");
    expect(mine.events.map((e) => e.status)).toEqual(["applied", "shortlisted", "accepted", "done"]);
    await expect(decideScholarship(other, org.id, a.id, "declined")).rejects.toThrow();
  });
});
