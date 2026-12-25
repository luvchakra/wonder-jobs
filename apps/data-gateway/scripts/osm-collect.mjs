#!/usr/bin/env node
/**
 * Weekly OpenStreetMap collection, run by GitHub Actions (osm-collect.yml), not by the app. It reads Geofabrik's free
 * daily extract of India (© OpenStreetMap contributors, ODbL), already cut down to named trades and practices by
 * osm-extract.py, gives each OpenStreetMap catalogue source the features its own query asks for, and delivers them to
 * the app, which maps and checks them like the source's own fetch (/api/cron/gateway-ingest).
 *
 * Why not the Overpass servers the sources' URLs name (WJ-1170): the main one isn't for commercial apps, and on
 * 2026-12-21 they answered 9 of 62 queries, so east and west India got nothing and other regions one city each. One
 * file a week is what OpenStreetMap asks bulk users to read instead. The URLs stay as each source's identity and query.
 *
 * Env: FEATURES (osm-extract.py's output), SITE (e.g. https://works.wonderapps.biz), CRON_SECRET.
 * Optional: ONLY (a catalogue file name to run alone), DRY_RUN=1 (counts, delivers nothing).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCES = join(dirname(fileURLToPath(import.meta.url)), "..", "sources");
/** The app counts a business as in a city up to this far from its centre (CITY_RADIUS_KM, wonderworks/find/cities.ts). */
const CITY_RADIUS_M = 25_000;
/** The gateway takes at most this many records in a delivery. */
const MAX_ITEMS = 10_000;
/** Far fewer named features than this means a broken extract, not an emptier India: nothing is delivered. */
export const MIN_FEATURES = 500;

/** The areas and tag filters an Overpass query of a catalogue source asks for. A query it can't read is an error. */
export function clausesOf(url) {
  const query = new URL(url).searchParams.get("data") ?? "";
  const clauses = [...query.matchAll(/nwr((?:\[[^\]]+\])+)\(around:(\d+),(-?[\d.]+),(-?[\d.]+)\)/g)].map(([, filters, radius, lat, lon]) => ({
    filters: [...filters.matchAll(/\["([^"]+)"(?:~"([^"]+)")?\]/g)].map(([, key, re]) => ({ key, re: re ? new RegExp(re) : null })),
    radius: Math.max(Number(radius), CITY_RADIUS_M),
    lat: Number(lat),
    lon: Number(lon),
  }));
  if (!clauses.length || clauses.some((c) => !c.filters.length)) throw new Error(`Can't read this source's query: ${query.slice(0, 160)}`);
  return clauses;
}

const RAD = Math.PI / 180;
export function metres(aLat, aLon, bLat, bLon) {
  const h = Math.sin(((bLat - aLat) * RAD) / 2) ** 2 + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.sin(((bLon - aLon) * RAD) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

/** Whether a feature carries every tag the clause asks for, wherever it is. */
const hasTags = (feature, clause) => clause.filters.every(({ key, re }) => feature.tags?.[key] !== undefined && (!re || re.test(feature.tags[key])));

/** Whether a feature is one the clause asks for: every tag filter matches, inside its circle. */
export function matches(feature, clause) {
  const at = feature.center ?? feature;
  return hasTags(feature, clause) && metres(at.lat, at.lon, clause.lat, clause.lon) <= clause.radius;
}

/** The features one catalogue source asks for, over all its cities, each once. */
export function featuresFor(def, features) {
  const clauses = [def.url, ...(def.extraUrls ?? [])].flatMap(clausesOf);
  return features.filter((f) => clauses.some((c) => matches(f, c)));
}

/**
 * The source that also takes its kind's places outside every listed city (WORKS-27): practices are few and mapped all over
 * India, and the whole country is in the extract already. A place inside any city stays with that city's own source.
 */
export const REST_OF_INDIA = "osm-therapists-more.json";
export function restOfIndia(defs, features) {
  const clauses = defs.flatMap((def) => [def.url, ...(def.extraUrls ?? [])].flatMap(clausesOf));
  return features.filter((f) => clauses.some((c) => hasTags(f, c)) && !clauses.some((c) => matches(f, c)));
}

async function deliver(site, secret, url, items) {
  const res = await fetch(`${site.replace(/\/$/, "")}/api/cron/gateway-ingest`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ url, items }) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** A source the admin hasn't added from Admin → Sources → Import yet: waiting on the owner, not a failed run. */
export const notAdded = (r) => r.status === 404 && /^No gateway source reads this URL/.test(String(r.body?.error ?? ""));

async function main() {
  const site = process.env.SITE, secret = process.env.CRON_SECRET, dry = process.env.DRY_RUN === "1";
  if (!dry && (!site || !secret)) { console.log("::warning::SITE and CRON_SECRET are needed"); return; }
  const features = readFileSync(process.env.FEATURES, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  if (features.length < MIN_FEATURES) throw new Error(`Only ${features.length} named features in the extract; nothing delivered (every source keeps what it had)`);
  const files = readdirSync(SOURCES).filter((f) => /^osm-(services|therapists)-.+\.json$/.test(f) && (!process.env.ONLY || f === process.env.ONLY));
  const read = (file) => JSON.parse(readFileSync(join(SOURCES, file), "utf8"));
  let refused = 0;
  for (const file of files) {
    const def = read(file);
    const items = featuresFor(def, features);
    if (file === REST_OF_INDIA) {
      const rest = restOfIndia(readdirSync(SOURCES).filter((f) => /^osm-therapists-.+\.json$/.test(f)).map(read), features);
      console.log(`${file}: ${items.length} places in its cities, ${rest.length} in the rest of India`);
      items.push(...rest);
    }
    if (dry) { console.log(`${file}: ${items.length} places (dry run, not delivered)`); continue; }
    if (!items.length) { console.log(`::warning::${file}: OpenStreetMap has no such place in its cities; nothing delivered (the source keeps what it had)`); continue; }
    if (items.length > MAX_ITEMS) console.log(`::warning::${file}: ${items.length} places, only the first ${MAX_ITEMS} delivered`);
    const r = await deliver(site, secret, def.url, items.slice(0, MAX_ITEMS));
    if (notAdded(r)) { console.log(`::warning::${file}: not added yet; add it from Admin → Sources → Import`); continue; }
    console.log(`${file}: ${items.length} places → ${r.status} ${JSON.stringify(r.body.results?.map((x) => ({ ok: x.body?.ok, valid: x.body?.valid })) ?? r.body.error ?? "")}`);
    if (r.status !== 200) { refused++; console.log(`::error::${file}: the app refused the delivery (${r.status})`); }
  }
  if (refused) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.log(`::error::${e.message}`); process.exitCode = 1; });
