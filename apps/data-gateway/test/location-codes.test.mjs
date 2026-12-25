import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeAll, validateSource } from "../src/core.mjs";

const base = { url: "https://api.example.org/places", kind: "json_api", modules: ["therapists"], publicBusinesses: true, permission: "terms_permit", permissionEvidence: "terms pending: the publisher confirms reuse of its public facility list", termsReviewed: true, redistributionAllowed: true, attribution: "Example register", itemsPath: "items" };
const run = (mapping, item) => normalizeAll({ ...validateSource({ ...base, mapping: { id: "id", title: "name", organization: "name", applyUrl: "url", ...mapping } }), id: "src_x" }, [{ id: "1", name: "Harbour Clinic", url: "https://clinic.example.org/", ...item }], "2026-11-29T00:00:00.000Z", Date.parse("2026-11-29")).results[0]?.location;

test("only the last part of a listed location is read as a country (WJ-912)", () => {
  // A US state code is a region, not the country it spells: CA is California here, not Canada.
  assert.equal(run({ location: ["city", "state", "country"] }, { city: "Downey", state: "CA", country: "US" }), "Downey, CA, United States");
  // A row whose country is missing keeps its state code as given; the country path is the last one listed.
  for (const st of ["IN", "GA", "DE", "AL", "CO", "MD"]) assert.equal(run({ location: ["city", "state", "country"] }, { city: "Springfield", state: st }), `Springfield, ${st}`);
  // A country given last is still named; a repeat is still left out.
  assert.equal(run({ location: ["city", "country"] }, { city: "Lyon", country: "FR" }), "Lyon, France");
  assert.equal(run({ location: ["city", "region", "country"] }, { city: "Pune", region: "Pune", country: "IN" }), "Pune, India");
});

test("Therapists' Overture source is valid and keeps only the mental-health group", () => {
  const def = JSON.parse(readFileSync(new URL("../sources/overture-therapists-in.json", import.meta.url), "utf8"));
  const businesses = JSON.parse(readFileSync(new URL("../sources/overture-places-in.json", import.meta.url), "utf8"));
  assert.notEqual(def.url, businesses.url, "its own URL, so the catalogue never mixes the two definitions");
  const s = { ...validateSource(def), id: "src_t" };
  assert.equal(s.enabled, false);
  assert.deepEqual(s.modules, ["therapists"]);
  assert.equal(s.mapping["attr.email"], undefined, "no email kept");
  const out = normalizeAll(s, [
    { id: "a", name: "Mind Matters Counselling", url: "https://explore.overturemaps.org/#17/19/72", city: "Mumbai", region: "Maharashtra", categories: "counseling;behavioral_or_mental_health_clinic;mental_health" },
    { id: "b", name: "Career Path Advisers", url: "https://explore.overturemaps.org/#17/19/72", city: "Mumbai", region: "Maharashtra", categories: "career_counseling;professional_service;professional" },
  ], "2026-11-29T00:00:00.000Z", Date.parse("2026-11-29"));
  assert.deepEqual(out.results.map((r) => r.title), ["Mind Matters Counselling"]);
  const groups = JSON.parse(readFileSync(new URL("../prospects/overture-places.json", import.meta.url), "utf8")).groups;
  assert.ok(groups.some((g) => g.id === "mental_health"));
  assert.ok(Math.abs(groups.reduce((a, g) => a + g.share, 0) - 1) < 1e-9, "shares still add up to the whole budget");
});

test("Overture's therapists source is delivered, never fetched: it says so until its first delivery (WORKS-27)", () => {
  const def = JSON.parse(readFileSync(new URL("../sources/overture-therapists-in.json", import.meta.url), "utf8"));
  assert.equal(validateSource(def).externalCollection, true);
  assert.equal(validateSource(def).enabled, false);
  assert.throws(() => validateSource({ ...def, externalCollection: "yes" }), /externalCollection/);
});
