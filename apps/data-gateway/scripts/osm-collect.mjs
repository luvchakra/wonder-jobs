#!/usr/bin/env node
/**
 * Weekly OpenStreetMap collection, run by GitHub Actions (osm-collect.yml), not by the app (owner, 2026-11-02): an
 * Overpass query can take minutes, longer than a serverless call allows. For each OpenStreetMap catalogue source it
 * asks the public Overpass servers, one query at a time with a pause between them and a polite User-Agent, then
 * delivers the businesses to the app, which maps and checks them like the source's own fetch (/api/cron/gateway-ingest).
 *
 * Env: SITE (e.g. https://works.wonderapps.biz), CRON_SECRET. Optional: ONLY (a catalogue file name to run alone).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SOURCES = join(dirname(fileURLToPath(import.meta.url)), "..", "sources");
const HOSTS = ["overpass-api.de", "overpass.private.coffee", "overpass.kumi.systems"];
const UA = "WorksLakeGateway/1.0 (WonderWorks weekly OpenStreetMap collection; +https://works.wonderapps.biz)";
const PAUSE_MS = 10_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * What an Overpass answer holds: its elements, or the server's own error. A busy or broken server often answers 200
 * with an HTML page ("runtime error: …"), and a query that ran out of time answers JSON with a "remark" and only part
 * of its elements; neither counts as an answer (WJ-1032: the 2026-12-14 run read both as "Unexpected token '<'").
 */
export function readOverpass(host, text) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    const said = text.replace(/<[^>]*>/g, " ").match(/(?:Error:?\s*)?((?:runtime|static) error:[^\n]*?)(?:\s{2,}|$)/i)?.[1]?.trim();
    throw new Error(`${host} answered a page, not data${said ? ` (${said.slice(0, 160)})` : ""}`);
  }
  if (typeof json.remark === "string" && /error|timed out|out of memory/i.test(json.remark)) throw new Error(`${host}: ${json.remark.slice(0, 160)}`);
  return Array.isArray(json.elements) ? json.elements : [];
}

async function overpass(url) {
  let last;
  // Two rounds over the servers: the main server is often busy for a minute, and the mirrors are sometimes down.
  for (let round = 0; round < 2; round++) {
    if (round) await sleep(60_000);
    for (const host of HOSTS) {
      const u = new URL(url);
      u.hostname = host;
      try {
        const res = await fetch(u, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(180_000) });
        if (res.status === 429 || res.status >= 500) { last = new Error(`${host} answered ${res.status}`); await sleep(30_000); continue; }
        if (!res.ok) throw new Error(`${host} answered ${res.status}`);
        return readOverpass(host, await res.text());
      } catch (e) {
        last = e;
      }
    }
  }
  throw last ?? new Error("No Overpass server answered");
}

async function deliver(site, secret, url, items) {
  const res = await fetch(`${site.replace(/\/$/, "")}/api/cron/gateway-ingest`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify({ url, items }) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** A source the admin hasn't added from Admin → Sources → Import yet: waiting on the owner, not a failed run. */
export const notAdded = (r) => r.status === 404 && /^No gateway source reads this URL/.test(String(r.body?.error ?? ""));

async function main() {
  const site = process.env.SITE, secret = process.env.CRON_SECRET;
  if (!site || !secret) { console.log("::warning::SITE and CRON_SECRET are needed"); return; }
  const files = readdirSync(SOURCES).filter((f) => /^osm-(services|therapists)-.+\.json$/.test(f) && (!process.env.ONLY || f === process.env.ONLY));
  // The run fails when the app refuses a delivery, or when no source got a single answer (Overpass unreachable). One
  // source whose queries all failed keeps what it had and is tried again next week: a warning, not a failed run.
  let refused = 0, unanswered = 0;
  for (const file of files) {
    const def = JSON.parse(readFileSync(join(SOURCES, file), "utf8"));
    const urls = [def.url, ...(def.extraUrls ?? [])];
    const seen = new Map();
    let ok = 0;
    for (const u of urls) {
      try {
        for (const el of await overpass(u)) seen.set(`${el.type}/${el.id}`, el);
        ok++;
      } catch (e) {
        console.log(`::warning::${file}: a query failed (${e.message})`);
      }
      await sleep(PAUSE_MS);
    }
    if (!ok) { unanswered++; console.log(`::warning::${file}: no query answered; nothing delivered (the source keeps what it had)`); continue; }
    const r = await deliver(site, secret, def.url, [...seen.values()]);
    if (notAdded(r)) { console.log(`::warning::${file}: not added yet; add it from Admin → Sources → Import`); continue; }
    console.log(`${file}: ${ok}/${urls.length} queries, ${seen.size} places → ${r.status} ${JSON.stringify(r.body.results?.map((x) => ({ ok: x.body?.ok, valid: x.body?.valid })) ?? r.body.error ?? "")}`);
    if (r.status !== 200) { refused++; console.log(`::error::${file}: the app refused the delivery (${r.status})`); }
  }
  if (files.length && unanswered === files.length) console.log("::error::No Overpass server answered any query this run");
  if (refused || (files.length && unanswered === files.length)) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e); process.exitCode = 1; });
