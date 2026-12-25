import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { clausesOf, featuresFor, notAdded, REST_OF_INDIA, restOfIndia } from "../scripts/osm-collect.mjs";

const SOURCES = new URL("../sources/", import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, SOURCES), "utf8"));
const files = readdirSync(SOURCES).filter((f) => /^osm-(services|therapists)-.+\.json$/.test(f));

test("every OpenStreetMap source's queries are understood, one circle or more a city", () => {
  assert.equal(files.length, 10);
  for (const f of files) {
    const def = read(f);
    for (const u of [def.url, ...def.extraUrls]) {
      const clauses = clausesOf(u);
      assert.equal(clauses.length, f.startsWith("osm-services") ? 1 : 2, f);
      for (const c of clauses) assert.ok(c.filters.some((x) => x.key === "name") && c.lat > 5 && c.lon > 65, f);
    }
  }
  assert.throws(() => clausesOf("https://overpass-api.de/api/interpreter?data=node(1)%3B"), /Can't read/);
});

const node = (id, lat, lon, tags) => ({ type: "node", id, lat, lon, tags: { name: `N${id}`, ...tags } });

test("a trade goes to the source of its own region, by its tag and its place", () => {
  const east = read("osm-services-east.json"), west = read("osm-services-west.json");
  const kolkata = node(1, 22.6, 88.4, { craft: "plumber" });
  const mumbai = { type: "way", id: 2, center: { lat: 19.1, lon: 72.9 }, tags: { name: "W", craft: "electrician" } };
  const otherCraft = node(3, 22.6, 88.4, { craft: "brewery" });
  const nowhere = node(4, 24.0, 84.0, { craft: "plumber" });
  const all = [kolkata, mumbai, otherCraft, nowhere];
  assert.deepEqual(featuresFor(east, all), [kolkata]);
  assert.deepEqual(featuresFor(west, all), [mumbai]);
});

test("a practice matches on either of the therapists query's two halves", () => {
  const south = read("osm-therapists-south.json");
  const psychologist = node(1, 12.97, 77.6, { healthcare: "psychologist" });
  const clinic = node(2, 12.97, 77.6, { amenity: "clinic", "healthcare:speciality": "psychiatry;neurology" });
  const dentist = node(3, 12.97, 77.6, { amenity: "clinic", "healthcare:speciality": "dentistry" });
  assert.deepEqual(featuresFor(south, [psychologist, clinic, dentist]), [psychologist, clinic]);
});

test("practices outside every listed city go to one source, once", () => {
  const defs = files.filter((f) => f.startsWith("osm-therapists")).map(read);
  assert.ok(files.includes(REST_OF_INDIA));
  const bengaluru = node(1, 12.97, 77.6, { healthcare: "psychologist" });
  const smallTown = node(2, 24.0, 84.0, { healthcare: "counselling" });
  const clinic = { type: "way", id: 3, center: { lat: 24.1, lon: 84.1 }, tags: { name: "C", amenity: "clinic", "healthcare:speciality": "psychiatry" } };
  const plumber = node(4, 24.0, 84.0, { craft: "plumber" });
  const hospital = node(5, 24.0, 84.0, { amenity: "hospital", "healthcare:speciality": "psychiatry" });
  assert.deepEqual(restOfIndia(defs, [bengaluru, smallTown, clinic, plumber, hospital]), [smallTown, clinic]);
});

test("a source not added from Admin is told apart from a refused delivery", () => {
  assert.equal(notAdded({ status: 404, body: { ok: false, error: "No gateway source reads this URL (add it from the catalogue first)" } }), true);
  assert.equal(notAdded({ status: 404, body: {} }), false);
  assert.equal(notAdded({ status: 401, body: { error: "No gateway source reads this URL" } }), false);
});
