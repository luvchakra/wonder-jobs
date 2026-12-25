import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const gateway = vi.hoisted(() => ({ calls: [] as Record<string, unknown>[], configured: true, rows: [] as { sourceName: string }[] }));
vi.mock("@/server/gateway/listings", () => ({
  gatewayListings: vi.fn(async (_module: string, input: { offset?: number; limit?: number; sourceNames?: string[] }) => {
    gateway.calls.push(input);
    const mine = gateway.rows.filter((r) => !input.sourceNames || input.sourceNames.includes(r.sourceName));
    const offset = input.offset ?? 0;
    return { configured: gateway.configured, results: mine.slice(offset, offset + (input.limit ?? 50)), sources: [] };
  }),
}));

import type { GatewayListing } from "../../../../data-gateway/src/core.mjs";
import * as gatewayCore from "../../../../data-gateway/src/core.mjs";
import { parseStructured } from "../../../../data-gateway/src/collect.mjs";
import { DIRECTORIES, directoryByKey, placeNames, readDirectoryTags, readsAsPractice } from "@/modules/therapists/directories";
import { shareOf } from "@/modules/therapists/share";
import { OSM_GATEWAY_NAME } from "@/wonderworks/find/osm";
import { fetchDirectory, fetchOsmPractices, rawFromDirectory, runTherapistsSource, THERAPISTS_SOURCES, therapistsSourceAvailable } from "./sources";
import { outside } from "./search";

const { validateSource } = gatewayCore as unknown as { validateSource: (s: unknown) => { modules: string[]; enabled: boolean; publicBusinesses?: boolean; externalRedistributionAllowed: boolean; attribution: string; minIntervalMinutes: number } };
const needsSetup = (m: string) => Object.assign(new Error(m), { name: "NeedsSetupError" });
const dir = (key: string) => directoryByKey(key)!;
const listing = (key: string, id: string, title: string, over: Partial<GatewayListing> = {}): GatewayListing => ({ id, module: "therapists", sourceId: `src_${key}`, sourceName: dir(key).gatewayName, sourceMethod: "json_api", title, organization: title, location: "", description: "", canonicalUrl: `https://listed.example.org/${id}`, publishedAt: null, observedAt: "2026-11-29T00:00:00Z", expiresAt: "2026-12-29T00:00:00Z", remote: false, attributes: {}, status: "active", ...over });

// Records as the gateway's own dry run of each source file returned them from the live source on 2026-11-29.
const SAMHSA = listing("samhsa", "t_1", "Pawnee Mental Health Services", { location: "Mankato, United States", canonicalUrl: "https://www.pawnee.org/", attributes: { kind: "MH", name2: "", phone: "785-378-3898", city: "Mankato", region: "KS", website: "https://www.pawnee.org" } });
const NY = listing("nyomh", "t_2", "Greater Binghamton Health Center", { location: "Binghamton, United States", description: "Assisted Competitive Employment", canonicalUrl: "https://data.ny.gov/resource/6nvr-tbv8?facility_code=0001&program_code=033", publishedAt: "2026-11-02T11:56:55.000Z", attributes: { kind: "Assisted Competitive Employment", category: "Support", phone: "(607)773-4262", city: "Binghamton", region: "NY", county: "Broome" } });
const FINESS = listing("finess", "t_3", "CMP SECTEUR SUD", { location: "Porto-Vecchio, CORSE DU SUD, France", canonicalUrl: "https://public.opendatasoft.com/explore/dataset/healthref-france-finess/table/?q=2A0003083", attributes: { kind: "Centre Médico-Psychologique (C.M.P.)", phone: "0495700111", city: "Porto-Vecchio", region: "Corse" } });
const PRACTO = listing("practo", "t_4", "Amaha Mental Health Centre", { sourceMethod: "crawl", location: "Indiranagar, Bangalore, India", description: "Amaha is a leading mental health organisation in Indira Nagar, Bengaluru, offering therapy, psychiatry and assessments.", canonicalUrl: "https://www.practo.com/bangalore/clinic/amaha-mental-health-community-centre", attributes: { lat: 12.978662667472, lon: 77.643368840218, rating: 5, reviews: 70, breadcrumb: "Bangalore Bangalore Clinics Multi-speciality Clinics" } });
const RECOVERY = listing("recovery", "t_5", "Lotus Life Center", { sourceMethod: "structured", location: "Coimbatore, Tamil Nadu, India", canonicalUrl: "https://recovery.com/lotus-life-center/", attributes: { lat: 19.076, lon: 72.8777, breadcrumb: "Asia India" } });
const CMHA = listing("cmha", "t_6", "Huron Perth Addiction and Mental Health Services – Huron Office", { location: "Canada", canonicalUrl: "https://cmha.ca/news/branches/huron-perth-addiction-and-mental-health-services-huron-office/", publishedAt: "2023-12-18T21:21:19.000Z" });

beforeEach(() => {
  gateway.calls.length = 0;
  gateway.configured = true;
  gateway.rows = [];
});

describe("a directory's practice as a listing", () => {
  it("keeps only what a register states: name, kind, town and region, its published phone and own website", () => {
    const raw = rawFromDirectory(SAMHSA, dir("samhsa"))!;
    expect(raw).toMatchObject({ title: "Pawnee Mental Health Services", location: "Mankato, KS, United States", city: "Mankato", applyUrl: "https://www.pawnee.org/", employerSite: false, postedAt: null });
    expect(raw.description).toBe("Mental-health treatment facility in Mankato, KS, United States. Listed on FindTreatment.gov.");
    expect(readDirectoryTags(raw.tags!)).toEqual({ dir: "samhsa", kind: "Mental-health treatment facility", web: "https://www.pawnee.org", phone: "785-378-3898" });
    // New York states each programme's kind in words; France's register is one kind of centre.
    expect(readDirectoryTags(rawFromDirectory(NY, dir("nyomh"))!.tags!)).toEqual({ dir: "nyomh", kind: "Assisted Competitive Employment", web: undefined, phone: "(607)773-4262" });
    expect(rawFromDirectory(FINESS, dir("finess"))).toMatchObject({ location: "Porto-Vecchio, Corse, France", description: "Centre médico-psychologique in Porto-Vecchio, Corse, France. Listed on FINESS." });
  });

  it("shows a crawled clinic by its own page's words, with no rating, coordinates, phone or address", () => {
    const raw = rawFromDirectory(PRACTO, dir("practo"))!;
    expect(raw).toMatchObject({ title: "Amaha Mental Health Centre", location: "Indiranagar, Bangalore, India", applyUrl: PRACTO.canonicalUrl });
    expect(raw.description).toMatch(/^Amaha is a leading mental health organisation/);
    expect(readDirectoryTags(raw.tags!)).toEqual({ dir: "practo", kind: "Clinic", web: undefined, phone: undefined });
    expect(JSON.stringify(raw)).not.toMatch(/12\.97|rating|reviews/);
    expect(rawFromDirectory(RECOVERY, dir("recovery"))!.description).toBe("Treatment centre in Coimbatore, Tamil Nadu, India. Listed on Recovery.com.");
    expect(rawFromDirectory(CMHA, dir("cmha"))!.location).toBe("Canada");
  });

  it("is practices only: no name, or a name that is only a person's, is left out; an http website is not kept", () => {
    expect(rawFromDirectory(listing("practo", "p1", ""), dir("practo"))).toBeNull();
    expect(rawFromDirectory(listing("practo", "p2", "Dr. Anita Sharma"), dir("practo"))).toBeNull();
    expect(rawFromDirectory(listing("practo", "p3", "Dr. Mehta's Mind Clinic"), dir("practo"))).not.toBeNull();
    expect(readDirectoryTags(rawFromDirectory(listing("samhsa", "p4", "Valley Counseling Center", { attributes: { website: "http://plain.example", phone: "call the desk" } }), dir("samhsa"))!.tags!)).toEqual({ dir: "samhsa", kind: "Mental-health treatment facility", web: undefined, phone: undefined });
  });
});

describe("Overture's places and Athena's centres (WJ-981)", () => {
  it("lists an Overture mental-health place by name, town and region, and leaves out crisis services and a person's name", () => {
    // As the Overture collector delivers a row of its mental_health group (WJ-912).
    const row = (title: string, category: string) => listing("overture", title, title, { location: "Mumbai, Maharashtra", canonicalUrl: "https://www.mindcare.example/", attributes: { category, city: "Mumbai", region: "Maharashtra", phone: "+91 22 1234 5678", website: "https://www.mindcare.example/", address: "12 Hill Road", postcode: "400050" } });
    const raw = rawFromDirectory(row("MindCare Counselling Centre", "behavioral_or_mental_health_clinic;mental_health"), dir("overture"))!;
    expect(raw).toMatchObject({ title: "MindCare Counselling Centre", location: "Mumbai, Maharashtra, India", city: "Mumbai" });
    expect(raw.description).toBe("Mental-health practice in Mumbai, Maharashtra, India. Listed on Overture Maps.");
    expect(readDirectoryTags(raw.tags!)).toEqual({ dir: "overture", kind: "Mental-health practice", web: "https://www.mindcare.example/", phone: "+91 22 1234 5678" });
    expect(JSON.stringify(raw)).not.toMatch(/Hill Road|400050/);
    expect(rawFromDirectory(row("City Crisis Line", "crisis_intervention_service;mental_health"), dir("overture"))).toBeNull();
    expect(rawFromDirectory(row("Dr. Anita Sharma", "behavioral_or_mental_health_clinic;mental_health"), dir("overture"))).toBeNull();
  });

  it("keeps an Overture place only when its name or website says it is a mental-health practice (WORKS-27)", () => {
    const keep = (name: string, website?: string) => readsAsPractice(name, website);
    // Names from Overture's 2026-12-16 release, all filed by it under counselling, psychology or addiction treatment.
    for (const n of ["Sugamya Counselling Centre", "Amitta Psychology Clinic", "Jan Kalyan Nasha Mukti Kendra", "OM Psychiatric Clinic", "Divine Psychiatry by Dr Sandeep Sharma", "Manovikas Clinic", "𝐏𝐬𝐲𝐜𝐡 𝐓𝐡𝐞𝐫𝐚𝐩𝐲 𝐂𝐨𝐮𝐧𝐬𝐞𝐥𝐥𝐢𝐧𝐠 𝐂𝐥𝐢𝐧𝐢𝐜"]) expect(keep(n), n).toBe(true);
    expect(keep("Mpower - The Centre (Bengaluru)", "https://mpowerminds.com/")).toBe(true);
    for (const n of ["Kerala Matrimony, part of Matrimony.com group", "Karunya Marriage Bureau", "Bata Shoe Store", "QHT Hair Transplant Clinic", "Samarpan Physiotherapy Clinic", "MICS Immigration Services Inc.", "Annapurna marriage hall", "Rattan Clinic", "Jaspreet Kaur Psychologist", "Psychologist Dr. Priyanka Sharma", "Sangam sexual treatment center"]) expect(keep(n), n).toBe(false);
    const rehab = listing("overture", "o1", "Come Back Rehab Centre", { location: "Pune, Maharashtra", attributes: { category: "abuse_and_addiction_treatment_center;mental_health", city: "Pune", region: "Maharashtra" } });
    expect(rawFromDirectory(rehab, dir("overture"))!.description).toBe("Addiction treatment centre in Pune, Maharashtra, India. Listed on Overture Maps.");
    // Other directories' lists are already only practices.
    expect(rawFromDirectory(listing("practo", "o2", "Rattan Clinic"), dir("practo"))).not.toBeNull();
  });

  it("reads Athena's centre page as a centre", () => {
    const page = `<script type="application/ld+json">${JSON.stringify({ "@type": ["MedicalClinic", "Hospital"], "@id": "https://www.athenabhs.com/luxus#hospital", name: "Athena Luxus, Delhi", url: "https://www.athenabhs.com/luxus", address: { addressLocality: "New Delhi", addressRegion: "Delhi" } })}</script>`;
    const [found] = parseStructured(page);
    const raw = rawFromDirectory(listing("athena", "a1", found.title, { sourceMethod: "crawl", location: found.location, canonicalUrl: found.canonicalUrl }), dir("athena"))!;
    expect(raw).toMatchObject({ title: "Athena Luxus, Delhi", location: "New Delhi, Delhi", applyUrl: "https://www.athenabhs.com/luxus" });
    expect(raw.description).toBe("Mental-health centre in New Delhi, Delhi. Listed on Athena Behavioral Health.");
  });
});

/** Directories whose open question Kunal has answered. Add one only on the owner's own word. */
const OWNER_CONFIRMED = new Set(["overture"]);

describe("the NPI Registry (WJ-982)", () => {
  const folder = join(process.cwd(), "..", "data-gateway", "sources");
  // An NPI-2 record as the registry's API returned it on 2026-11-29 (CA, taxonomy "Mental Health"): its mailing address first.
  const record = (name: string, number: string) => ({
    number,
    basic: { organization_name: name, last_updated: "2017-05-15", authorized_official_first_name: "RONNIE", authorized_official_last_name: "FERNANDEZ", authorized_official_telephone_number: "3237933595" },
    addresses: [
      { address_purpose: "MAILING", address_1: "PO BOX 1404", city: "REDONDO BEACH", state: "CA", postal_code: "902770000", telephone_number: "310-000-0000" },
      { address_purpose: "LOCATION", address_1: "2390 CRENSHAW BLVD", city: "TORRANCE", state: "CA", postal_code: "905011234", telephone_number: "310-291-9997" },
    ],
    taxonomies: [{ desc: "Counselor, Mental Health", primary: true }],
  });

  it("keeps organisations named as practices at their practice location, and never the official, a street or a crisis line", () => {
    const def = JSON.parse(readFileSync(join(folder, "npi-mental-health-organisations-1.json"), "utf8"));
    const { normalizeAll } = gatewayCore as unknown as { normalizeAll: (s: unknown, items: unknown[], at: string) => { results: GatewayListing[]; filtered: number } };
    const out = normalizeAll({ ...validateSource(def), id: "src_npi" }, [record("1404 FAMILY CENTER", "1639606221"), record("10-20 CLUB INC.", "1831665538"), record("1736 FAMILY CRISIS CENTER", "1992837694")], "2026-11-29T00:00:00.000Z");
    expect(out.filtered).toBe(2);
    expect(out.results).toHaveLength(1);
    const l = out.results[0];
    expect(l).toMatchObject({ title: "1404 FAMILY CENTER", location: "TORRANCE, CA, United States", canonicalUrl: "https://npiregistry.cms.hhs.gov/provider-view/1639606221", sourceName: dir("npi").gatewayName });
    expect(JSON.stringify(l)).not.toMatch(/RONNIE|FERNANDEZ|3237933595|CRENSHAW|905011234|REDONDO|PO BOX/);
    const raw = rawFromDirectory(l, dir("npi"))!;
    expect(raw).toMatchObject({ location: "TORRANCE, CA, United States", city: "TORRANCE" });
    expect(readDirectoryTags(raw.tags!)).toEqual({ dir: "npi", kind: "Mental-health practice", web: undefined, phone: "310-291-9997" });
  });
});

describe("reading a directory from the gateway", () => {
  it("reads only its own source's listings, by place under its everyday names, and each practice once", async () => {
    gateway.rows = [PRACTO, { ...PRACTO, id: "t_4b" }, SAMHSA];
    const jobs = await fetchDirectory(dir("practo"), { query: "anxiety", locations: ["Bengaluru"] }, needsSetup);
    expect(jobs.map((j) => j.title)).toEqual(["Amaha Mental Health Centre"]);
    expect(jobs[0].sourceId).toBe("thp_practo");
    // The client's words are never sent to the gateway; the place is, with its other name.
    expect(gateway.calls[0]).toMatchObject({ query: "", places: ["bengaluru", "bangalore"], sourceNames: ["Practo (practo.com)"] });
    expect(placeNames("Pune ")).toEqual(["pune", "poona"]);
    expect(placeNames("Mysuru")).toEqual(["mysuru"]);
  });

  it("stops after a few pages, and OpenStreetMap reads only its own source too", async () => {
    gateway.rows = Array.from({ length: 950 }, (_, i) => ({ ...SAMHSA, id: `s_${i}`, canonicalUrl: `https://site${i}.example.org/` }));
    expect(await fetchDirectory(dir("samhsa"), { query: "", locations: [] }, needsSetup)).toHaveLength(200);
    expect(await fetchDirectory(dir("samhsa"), { query: "", locations: ["Kansas"] }, needsSetup)).toHaveLength(300);
    gateway.calls.length = 0;
    expect(await fetchOsmPractices({ query: "", locations: [] }, needsSetup)).toEqual([]);
    expect(gateway.calls[0]).toMatchObject({ sourceNames: [OSM_GATEWAY_NAME] });
  });

  it("a source whose rows are mostly left out is read further, so its practices still fill the page", async () => {
    const row = { ...SAMHSA, sourceName: dir("overture").gatewayName };
    gateway.rows = Array.from({ length: 950 }, (_, i) => ({ ...row, id: `o_${i}`, title: i % 3 ? `Shubh Vivah Bureau ${i}` : `Mind Care Counselling Centre ${i}`, organization: "", canonicalUrl: `https://place${i}.example.org/`, attributes: { category: "mental_health", city: "Pune" } }));
    const jobs = await fetchDirectory(dir("overture"), { query: "", locations: [] }, needsSetup);
    expect(jobs.length).toBeGreaterThanOrEqual(200);
    expect(jobs.every((j) => /Mind Care/.test(j.title))).toBe(true);
  });

  it("says Needs setup when the gateway isn't configured, and is one source per directory", async () => {
    gateway.configured = false;
    const s = THERAPISTS_SOURCES.find((x) => x.id === "thp_samhsa")!;
    await expect(runTherapistsSource(s, { query: "", locations: [] }, needsSetup)).rejects.toMatchObject({ name: "NeedsSetupError" });
    expect(therapistsSourceAvailable(s)).toBe(false);
    for (const d of DIRECTORIES) {
      const rec = THERAPISTS_SOURCES.find((x) => x.id === d.sourceId)!;
      expect(rec).toMatchObject({ module: "therapists", liveRead: true, name: d.name });
      // Never says a source's terms are cleared: pending, unless the owner's own confirmation is recorded with its date.
      expect(rec.statusReason).toMatch(OWNER_CONFIRMED.has(d.key) ? /The owner confirmed the credit wording on \d{4}-\d{2}-\d{2}/ : /^terms pending: /);
      expect(rec.description).not.toMatch(/verified|cleared|approved by/i);
    }
    expect(new Set(THERAPISTS_SOURCES.map((x) => x.id)).size).toBe(THERAPISTS_SOURCES.length);
  });
});

describe("a directory's practice in Find", () => {
  const opportunity = (raw: NonNullable<ReturnType<typeof rawFromDirectory>>, sourceId: string, sourceName: string) =>
    ({ id: "opp_1", title: raw.title, employer: { name: raw.company }, locations: [raw.location], description: raw.description, canonicalApplyUrl: raw.applyUrl, enrichment: { tags: raw.tags }, sourceRecords: [{ sourceId, sourceName, canonical: true }] }) as unknown as Parameters<typeof outside>[0];

  it("names the source that listed it, links to the practice's own site and to the source's page, and carries open data's credit", () => {
    const l = outside(opportunity(rawFromDirectory(SAMHSA, dir("samhsa"))!, "thp_samhsa", "FindTreatment.gov"));
    expect(l).toMatchObject({ origin: "outside", listedOn: "FindTreatment.gov", practiceKind: "Mental-health treatment facility", phone: "785-378-3898", applyUrl: "https://www.pawnee.org", mapUrl: "https://www.pawnee.org/", attribution: "Source: SAMHSA FindTreatment.gov", sourceId: "thp_samhsa" });
    expect(l.postingId).toBeUndefined();
    expect(shareOf(l)).toMatchObject({ originalLabel: "Their page on FindTreatment.gov", credit: "Source: SAMHSA FindTreatment.gov" });
    // A directory with no open-data credit shows none, and never OpenStreetMap's.
    const p = outside(opportunity(rawFromDirectory(PRACTO, dir("practo"))!, "thp_practo", "Practo"));
    expect(p).toMatchObject({ listedOn: "Practo", practiceKind: "Clinic", applyUrl: PRACTO.canonicalUrl });
    expect(p.attribution).toBeUndefined();
    expect(p.phone).toBeUndefined();
  });
});

describe("the Therapists directory source files", () => {
  const folder = join(process.cwd(), "..", "data-gateway", "sources");
  const mine = readdirSync(folder).filter((f) => /^(practo-clinics|recovery|mindtalk|headspace|samhsa-mental-health|ny-omh|finess-cmp|cmha|athena|overture-therapists|npi-mental-health)/.test(f));
  const defs = mine.map((f) => [f, JSON.parse(readFileSync(join(folder, f), "utf8")) as Record<string, unknown>] as const);

  it("are valid, Therapists only, practices only, start paused, and each belongs to a directory the module shows", () => {
    expect(defs).toHaveLength(21);
    for (const [f, def] of defs) {
      const s = validateSource(def);
      expect(s.modules, f).toEqual(["therapists"]);
      expect(s.enabled, f).toBe(false);
      expect(s.publicBusinesses, f).toBe(true);
      expect(s.externalRedistributionAllowed, f).toBe(false);
      expect(DIRECTORIES.some((d) => d.gatewayName === s.attribution), f).toBe(true);
      expect(String(def.permissionEvidence), f).toMatch(def.attribution === dir("overture").gatewayName ? /The owner confirmed that credit on \d{4}-\d{2}-\d{2}/ : /Terms pending: /);
      // What is kept of a record (its id is only hashed): never an email, a street address or a named person.
      const kept = Object.entries((def.mapping ?? {}) as Record<string, unknown>).filter(([k]) => k !== "id");
      expect(JSON.stringify(kept), f).not.toMatch(/email|street|address_1|authorized_official/i);
      expect(s.minIntervalMinutes, f).toBeGreaterThanOrEqual(360);
    }
  });

  it("reads a clinic's or centre's page as a business, and never a doctor's", () => {
    const page = `<script type="application/ld+json">${JSON.stringify([
      { "@type": "MedicalClinic", name: "Calm Minds Clinic", url: "https://www.practo.com/pune/clinic/calm-minds", telephone: "+91 20 1234 5678", address: { "@type": "PostalAddress", streetAddress: "12 Rose Lane", addressLocality: "Kothrud", addressRegion: "Pune" } },
      { "@type": "Physician", name: "Dr. Anita Sharma", url: "https://www.practo.com/pune/doctor/anita-sharma" },
      { "@type": "MedicalBusiness", name: "Lotus Life Center", url: "https://recovery.com/lotus-life-center/", address: { addressLocality: "Coimbatore", addressRegion: "Tamil Nadu" } },
    ])}</script>`;
    const found = parseStructured(page);
    expect(found.map((x: { title: string }) => x.title)).toEqual(["Calm Minds Clinic", "Lotus Life Center"]);
    expect(found[0]).toMatchObject({ location: "Kothrud, Pune", canonicalUrl: "https://www.practo.com/pune/clinic/calm-minds" });
    expect(JSON.stringify(found)).not.toMatch(/Rose Lane|1234 5678|Anita/);
  });
});
