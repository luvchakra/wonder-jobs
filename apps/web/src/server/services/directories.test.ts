import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/supabase", () => ({ getSupabaseAdmin: () => null, touchTenant: async () => undefined }));
const gateway = vi.hoisted(() => ({ configured: true, active: undefined as number | undefined, rows: [] as GatewayListing[] }));
vi.mock("@/server/gateway/listings", () => ({
  gatewayListings: vi.fn(async (_module: string, input: Record<string, unknown>) => {
    const offset = (input.offset as number) ?? 0;
    const mine = (n: string) => !!(input.sourceNames as string[] | undefined)?.includes(n) || !!(input.sourceMatch as ((n: string) => boolean) | undefined)?.(n);
    return { configured: gateway.configured, results: gateway.rows.filter((r) => mine(r.sourceName)).slice(offset, offset + ((input.limit as number) ?? 50)), sources: [], ...(gateway.active === undefined ? {} : { active: gateway.active }) };
  }),
}));

import type { GatewayListing } from "../../../../data-gateway/src/core.mjs";
import { parseStructured } from "../../../../data-gateway/src/collect.mjs";
import { directoryTradeOf, readProTags, termsFromPro } from "@/modules/services/domain";
import { DIRECTORIES, directoryOf, rawFromDirectory, runServicesSource, SERVICES_SOURCES, servicesSourceAvailable } from "./sources";
import { CATALOGUE } from "@/server/gateway/catalogue";

const needsSetup = (m: string) => Object.assign(new Error(m), { name: "NeedsSetupError" });
const dir = (id: string) => DIRECTORIES.find((d) => d.id === id)!;
const listing = (sourceName: string, title: string, location: string, canonicalUrl: string, attributes: GatewayListing["attributes"] = {}): GatewayListing =>
  ({ id: `services_${title.length}_${location.length}`, module: "services", sourceId: "src_x", sourceName, title, organization: title, location, description: "", canonicalUrl, status: "active", attributes }) as unknown as GatewayListing;

beforeEach(() => {
  gateway.configured = true;
  gateway.rows = [];
});

describe("a directory's business as a listing (recorded from the live pages, 2026-11-29)", () => {
  it("Hotfrog India: the trade from its definition's name, the city from the first part of its place", () => {
    const raw = rawFromDirectory(dir("svc_hotfrog_in"), listing("Hotfrog India · Packers and movers (hotfrog.in)", "Houseneed", "Gurgaon, Haryana", "https://www.hotfrog.in/company/AArCnAkgeomQdQOjeXwJJQ/houseneed/gurgaon", { lat: 28.46818, lon: 77.079523 }))!;
    expect(raw).toMatchObject({ title: "Houseneed", location: "Gurgaon", city: "Gurgaon", applyUrl: "https://www.hotfrog.in/company/AArCnAkgeomQdQOjeXwJJQ/houseneed/gurgaon", employerSite: false });
    const facts = readProTags(raw.tags!);
    expect(facts).toEqual({ cat: "Moving & packing", skills: ["Packers and movers"], city: "Gurgaon" });
    expect(termsFromPro(facts)).toMatchObject({ lane: "local", category: "Moving & packing", areas: ["Gurgaon"] });
    expect(readProTags(rawFromDirectory(dir("svc_hotfrog_in"), listing("Hotfrog India · Interior designers (hotfrog.in)", "Studio A", "Pune, Maharashtra", "https://www.hotfrog.in/company/a/studio-a/pune"))!.tags!).cat).toBe("Design, build & renovation");
  });

  it("Fresha: a salon is Beauty & wellness, its city the first part of its place; a map link is never its website", () => {
    const raw = rawFromDirectory(dir("svc_fresha"), listing("Fresha (fresha.com)", "Let's Fade - Dubai Barbers", "Dubai, Dubai", "https://www.fresha.com/a/lets-fade-dubai-barbers-dubai-wasl-r404-karama-24-35th-street-hjqh5lcs", { rating: 5, website: "https://www.google.com/maps/place/?q=place_id:x", breadcrumb: "Hair Salon The United Arab Emirates Sharjah" }))!;
    expect(raw).toMatchObject({ city: "Dubai", location: "Dubai" });
    expect(readProTags(raw.tags!)).toEqual({ cat: "Beauty & wellness", city: "Dubai", rating: 5 });
    expect(JSON.stringify(raw)).not.toContain("google.com/maps");
  });

  it("Yellow Pages: the trade from the page's breadcrumb; a trade this module doesn't offer is left out", () => {
    const raw = rawFromDirectory(dir("svc_yellowpages_us"), listing("Yellow Pages US (yellowpages.com)", "RR Plumbing Roto-Rooter", "New York, NY", "https://www.yellowpages.com/new-york-ny/mip/rr-plumbing-roto-rooter-574238364", { breadcrumb: "New York, NY > Plumbers" }))!;
    expect(readProTags(raw.tags!)).toEqual({ cat: "Plumbing", skills: ["Plumbers"], city: "New York" });
    expect(rawFromDirectory(dir("svc_yellowpages_us"), listing("Yellow Pages US (yellowpages.com)", "Joe's Pizza", "New York, NY", "https://www.yellowpages.com/new-york-ny/mip/joes-1", { breadcrumb: "New York, NY > Pizza" }))).toBeNull();
    expect(rawFromDirectory(dir("svc_yellowpages_us"), listing("Yellow Pages US (yellowpages.com)", "", "Dallas, TX", "https://www.yellowpages.com/dallas-tx/mip/x-1", { breadcrumb: "Dallas, TX > Plumbers" }))).toBeNull();
  });

  it("ThreeBestRated and WeddingBazaar: the trade from the stored breadcrumb or the profile's address", () => {
    const tbr = rawFromDirectory(dir("svc_threebestrated_in"), listing("ThreeBestRated (threebestrated.in)", "NEW STAR ELECTRICALS", "Agra, Uttar Pradesh", "https://threebestrated.in/electricians-in-agra-up#goto-business1", { breadcrumb: "Best Rated › Agra › Electricians" }))!;
    expect(readProTags(tbr.tags!)).toEqual({ cat: "Electrician", skills: ["Electricians"], city: "Agra" });
    const wb = rawFromDirectory(dir("svc_weddingbazaar"), listing("WeddingBazaar (weddingbazaar.com)", "Ammu Photography", "Adilabad, Adilabad", "https://www.weddingbazaar.com/wedding-photographers/adilabad/ammu-photography", { breadcrumb: "Wedding Photographers › Adilabad › Ammu Photography" }))!;
    expect(readProTags(wb.tags!)).toEqual({ cat: "Wedding & events", skills: ["Wedding photographers"], city: "Adilabad" });
    expect(directoryTradeOf("Beauty Parlours")).toBe("Beauty & wellness");
    expect(directoryTradeOf("Gym")).toBe("Beauty & wellness");
    expect(directoryTradeOf("Event Management Companies")).toBe("Wedding & events");
  });

  it("names the module's trades from a directory's own words", () => {
    expect(directoryTradeOf("Electricians")).toBe("Electrician");
    expect(directoryTradeOf("Removalists")).toBe("Moving & packing");
    expect(directoryTradeOf("Movers")).toBe("Moving & packing");
    expect(directoryTradeOf("Cleaning services")).toBe("Home cleaning");
    expect(directoryTradeOf("Mehndi artists")).toBe("Wedding & events");
    expect(directoryTradeOf("Fotografo matrimonio")).toBe("Wedding & events");
    expect(directoryTradeOf("Nail Salon")).toBe("Beauty & wellness");
    expect(directoryTradeOf("Pizza")).toBeUndefined();
  });

  it("reads a recorded Yellow Pages page through the gateway's own parser: each business with its own page, never its phone or street", () => {
    const html = readFileSync(join(__dirname, "fixtures/yellowpages-au.html"), "utf8");
    const records = parseStructured(html);
    expect(records.length).toBe(2);
    const raws = records.map((r) => rawFromDirectory(dir("svc_yellowpages_au"), listing("Yellow Pages Australia (yellowpages.com.au)", r.title as string, r.location as string, r.canonicalUrl as string, (r.attributes ?? {}) as GatewayListing["attributes"])));
    expect(raws.map((r) => r && readProTags(r.tags!))).toEqual([
      { cat: "Plumbing", skills: ["Plumbers & Gasfitters"], rating: 4.67, reviews: 15 },
      { cat: "Plumbing", skills: ["Plumbers & Gasfitters"], city: "Castle Hill" },
    ]);
    expect(JSON.stringify(raws)).not.toMatch(/9191|0400|Anella/);
  });
});

describe("the directory sources", () => {
  it("each is its own Talent & Services source, read from the gateway only, and needs the gateway", async () => {
    for (const d of DIRECTORIES) {
      const s = SERVICES_SOURCES.find((x) => x.id === d.id)!;
      expect(s).toMatchObject({ module: "services", name: d.name });
      expect(servicesSourceAvailable(s)).toBe(false);
    }
    gateway.configured = false;
    await expect(runServicesSource(SERVICES_SOURCES.find((s) => s.id === "svc_fresha")!, { query: "salon", locations: [] }, needsSetup)).rejects.toMatchObject({ name: "NeedsSetupError" });
  });

  it("says it needs setup when nothing collects it, never that nothing matched", async () => {
    gateway.configured = true;
    gateway.active = 0;
    await expect(runServicesSource(SERVICES_SOURCES.find((s) => s.id === "svc_hotfrog_in")!, { query: "plumber", locations: [] }, needsSetup)).rejects.toMatchObject({ name: "NeedsSetupError", message: expect.stringContaining("isn't being collected") });
    gateway.active = undefined;
  });

  it("answers with its own listings only, narrowed to the client's places", async () => {
    gateway.rows = [
      listing("Fresha (fresha.com)", "Alchemic Beauty Studio", "Mumbai, Maharashtra", "https://www.fresha.com/a/alchemic-1"),
      listing("Fresha (fresha.com)", "Opera Club Salon", "Bengaluru, Karnataka", "https://www.fresha.com/a/opera-1"),
      listing("Hotfrog India · Beauty salons (hotfrog.in)", "Another Salon", "Mumbai, Maharashtra", "https://www.hotfrog.in/company/x/another-salon/mumbai"),
    ];
    const { jobs } = await runServicesSource(SERVICES_SOURCES.find((s) => s.id === "svc_fresha")!, { query: "salon", locations: ["Mumbai"] }, needsSetup);
    expect(jobs.map((j) => j.title)).toEqual(["Alchemic Beauty Studio"]);
  });

  it("every directory's gateway definitions are in the catalogue, carry its attribution and the services module only", () => {
    const files = Object.entries(CATALOGUE).filter(([, f]) => DIRECTORIES.some((d) => directoryOf(d)(String(f.attribution))));
    for (const d of DIRECTORIES) expect(files.some(([, f]) => directoryOf(d)(String(f.attribution))), d.id).toBe(true);
    for (const [name, f] of files) {
      expect(f.modules, name).toEqual(["services"]);
      expect(f.permissionEvidence, name).toMatch(/^terms pending/);
      expect(f.publicBusinesses, name).toBe(true);
    }
  });
});
