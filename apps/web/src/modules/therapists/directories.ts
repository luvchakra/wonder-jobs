/**
 * Directories and registers of practices that the data gateway collects for Therapists (WJ-980), beside OpenStreetMap:
 * a public register of facilities (SAMHSA, New York State, France's FINESS), an organisation's own list of its centres
 * (Mindtalk, headspace, the Canadian Mental Health Association), or a directory of clinics and centres (Practo,
 * Recovery.com). Practices, centres and programmes only, never a person's profile. Each is its own source in a search,
 * with its own count, and a listing says which one listed it. Nothing about a practice is checked or claimed.
 */
export interface Directory {
  /** Short key, carried on a listing's tags (`dir:<key>`). */
  key: string;
  /** The WorksLake source id. */
  sourceId: string;
  /** The name the gateway's source files carry (their `attribution`): how this source recognises its own listings. */
  gatewayName: string;
  /** What a client reads: "Listed on <name>". */
  name: string;
  provider: string;
  /** Countries it covers, as its source files state. */
  geography: string[];
  /** The country a listing's place ends with, when the source covers one country. */
  country?: string;
  /** What kind of practice a listing is when the source doesn't say per listing. */
  kind: string;
  /** The source states each listing's kind in words a client reads (New York's programme types). */
  ownKind?: boolean;
  description: string;
  /** What the owner still confirms. Never shown to a client. */
  termsPending: string;
  /** Open data's credit, shown on every listing it gave. */
  credit?: string;
  /** Categories the source lists that the module leaves out (crisis services wait on legal review, §7). */
  excludeCategory?: RegExp;
}

export const DIRECTORIES: Directory[] = [
  {
    key: "practo",
    sourceId: "thp_practo",
    gatewayName: "Practo (practo.com)",
    name: "Practo",
    provider: "Practo",
    geography: ["IN"],
    country: "India",
    kind: "Clinic",
    description: "Clinics Practo lists under psychiatry and psychology in sixteen Indian cities, as each clinic's page states it: name, area and city, its description. Clinics only, never a doctor's profile. Collected by the data gateway on a schedule, never per search. No phone, email or street address is copied.",
    termsPending: "terms pending: Practo's terms on automated access.",
  },
  {
    key: "recovery",
    sourceId: "thp_recovery",
    gatewayName: "Recovery.com",
    name: "Recovery.com",
    provider: "Recovery.com",
    geography: ["global"],
    kind: "Treatment centre",
    description: "Mental-health and addiction treatment centres listed on Recovery.com, in India and worldwide, as each centre's page states it: name, town and region. Centres only. Collected by the data gateway on a schedule, never per search. No phone, email or street address is copied.",
    termsPending: "terms pending: Recovery.com's terms of use.",
  },
  {
    key: "mindtalk",
    sourceId: "thp_mindtalk",
    gatewayName: "Mindtalk (mindtalk.in)",
    name: "Mindtalk",
    provider: "Mindtalk by Cadabams",
    geography: ["IN"],
    country: "India",
    kind: "Mental-health centre",
    description: "Mindtalk's own mental-health centres in Bengaluru, as its centre pages state them. Collected weekly by the data gateway.",
    termsPending: "terms pending: Mindtalk's terms.",
  },
  {
    key: "samhsa",
    sourceId: "thp_samhsa",
    gatewayName: "SAMHSA FindTreatment.gov",
    name: "FindTreatment.gov",
    provider: "SAMHSA (US Department of Health and Human Services)",
    geography: ["US"],
    country: "United States",
    kind: "Mental-health treatment facility",
    description: "Mental-health treatment facilities in the United States from SAMHSA's FindTreatment.gov locator: name, town and state, published phone and own website. Facilities only. Collected weekly by the data gateway, never per search.",
    termsPending: "terms pending: SAMHSA's guide says access is for approved users; the owner asks SAMHSA to confirm.",
    credit: "Source: SAMHSA FindTreatment.gov",
  },
  {
    key: "nyomh",
    sourceId: "thp_nyomh",
    gatewayName: "New York State Office of Mental Health (data.ny.gov)",
    name: "New York State OMH",
    provider: "New York State Office of Mental Health",
    geography: ["US"],
    country: "United States",
    kind: "Mental-health programme",
    ownKind: true,
    description: "Outpatient and support programmes the New York State Office of Mental Health licenses or funds (open data, data.ny.gov, updated monthly): the facility, town, kind of programme and published phone. Emergency and crisis programmes are left out. Collected weekly by the data gateway.",
    termsPending: "terms pending: the Open NY terms of use and the credit wording.",
    credit: "Source: New York State Office of Mental Health, data.ny.gov",
  },
  {
    key: "finess",
    sourceId: "thp_finess",
    gatewayName: "FINESS (Ministère de la Santé, France)",
    name: "FINESS",
    provider: "Ministère de la Santé (France)",
    geography: ["FR"],
    country: "France",
    kind: "Centre médico-psychologique",
    description: "France's public community mental-health centres (centres médico-psychologiques) from FINESS, the national register of health establishments (Licence Ouverte): name, commune, department and published phone. Collected weekly by the data gateway.",
    termsPending: "terms pending: the Licence Ouverte credit wording.",
    credit: "Source: FINESS, Ministère de la Santé (Licence Ouverte)",
  },
  {
    key: "cmha",
    sourceId: "thp_cmha",
    gatewayName: "Canadian Mental Health Association (cmha.ca)",
    name: "CMHA",
    provider: "Canadian Mental Health Association",
    geography: ["CA"],
    country: "Canada",
    kind: "Community mental-health association branch",
    description: "Branches and regional offices of the Canadian Mental Health Association, from its own site: the branch's name and its page. Collected weekly by the data gateway.",
    termsPending: "terms pending: CMHA's terms of use.",
  },
  {
    key: "headspace",
    sourceId: "thp_headspace",
    gatewayName: "headspace (headspace.org.au)",
    name: "headspace",
    provider: "headspace National Youth Mental Health Foundation",
    geography: ["AU"],
    country: "Australia",
    kind: "Youth mental-health centre",
    description: "headspace's own youth mental-health centres across Australia, as its centre pages state them: name, town and state. Collected by the data gateway on a schedule.",
    termsPending: "terms pending: headspace's terms of use.",
  },
  {
    key: "npi",
    sourceId: "thp_npi",
    gatewayName: "NPI Registry (CMS NPPES)",
    name: "NPI Registry",
    provider: "US Centers for Medicare & Medicaid Services (NPPES)",
    geography: ["US"],
    country: "United States",
    kind: "Mental-health practice",
    description: "Organisations in the United States registered in the federal NPI Registry with a mental-health kind of care (counselling practices, mental-health clinics and centres) whose name reads as a practice: name, the practice location's town and state, its published phone. Organisations only, never an individual provider or the organisation's official. Collected weekly by the data gateway, never per search.",
    termsPending: "terms pending: CMS's data-dissemination notice for the NPPES registry.",
    credit: "Source: NPI Registry, CMS NPPES",
  },
  {
    key: "athena",
    sourceId: "thp_athena",
    gatewayName: "Athena Behavioral Health (athenabhs.com)",
    name: "Athena Behavioral Health",
    provider: "Athena Behavioral Health",
    geography: ["IN"],
    country: "India",
    kind: "Mental-health centre",
    description: "Athena Behavioral Health's own mental-health and rehabilitation centres in Delhi NCR and Guwahati, as its centre pages state them: name, area and city. Collected weekly by the data gateway.",
    termsPending: "terms pending: Athena's website terms for reuse.",
  },
  {
    key: "overture",
    sourceId: "thp_overture",
    gatewayName: "Overture Maps Foundation (CDLA Permissive 2.0)",
    name: "Overture Maps",
    provider: "Overture Maps Foundation",
    geography: ["IN"],
    country: "India",
    kind: "Mental-health practice",
    description: "Counselling, psychology, psychiatry and addiction-treatment practices in India from Overture Maps' open places data (its mental-health group), businesses only: name, town and region, published phone and own website. Delivered by the gateway's Overture collection, never per search.",
    termsPending: "terms pending: the Overture attribution wording.",
    credit: "Source: Overture Maps Foundation (CDLA Permissive 2.0)",
    excludeCategory: /crisis/i,
  },
];

export const directoryByKey = (key: string | undefined) => DIRECTORIES.find((d) => d.key === key);
export const directoryBySource = (sourceId: string) => DIRECTORIES.find((d) => d.sourceId === sourceId);

/** What a directory listing carries through WorksLake's tags (`key:value`, written by the source, read back for display). */
export interface DirectoryFacts {
  dir: string;
  kind?: string;
  web?: string;
  phone?: string;
}

export function directoryTags(f: DirectoryFacts): string[] {
  return [`dir:${f.dir}`, ...(f.kind ? [`kind:${f.kind}`] : []), ...(f.web ? [`web:${f.web}`] : []), ...(f.phone ? [`tel:${f.phone}`] : [])];
}

/** `null` for a listing no directory gave (an OpenStreetMap practice). */
export function readDirectoryTags(tags: string[]): DirectoryFacts | null {
  const get = (k: string) => tags.find((t) => t.startsWith(`${k}:`))?.slice(k.length + 1) || undefined;
  const dir = get("dir");
  return dir ? { dir, kind: get("kind"), web: get("web"), phone: get("tel") } : null;
}

/** A place's other everyday names, so "Bengaluru" finds what a directory files under "Bangalore". Lower case. */
const PLACE_NAMES: string[][] = [["bengaluru", "bangalore"], ["mumbai", "bombay"], ["gurugram", "gurgaon"], ["kochi", "cochin", "ernakulam"], ["kolkata", "calcutta"], ["chennai", "madras"], ["delhi", "new delhi"], ["pune", "poona"], ["thiruvananthapuram", "trivandrum"], ["new york", "new york city"]];
export function placeNames(place: string): string[] {
  const p = place.trim().toLowerCase();
  if (!p) return [];
  return PLACE_NAMES.find((g) => g.includes(p)) ?? [p];
}
