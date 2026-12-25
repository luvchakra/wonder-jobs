#!/usr/bin/env node
/**
 * Stops a production release whose database changes haven't been run. The first step of Vercel's production build
 * (vercel.json): it compares supabase/migrations with the names recorded in the live database's
 * public._wonderjobs_migrations. One missing fails the build, so the version already live stays live, and the log names
 * the file. Run the migration, record its name, then redeploy.
 *
 * Anywhere else (CI, previews, a laptop) it does nothing. If the database can't be asked, it says so and lets the build
 * go on: an unreadable database must not block a fix.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const migrationFiles = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

/** The migrations this release needs that the database has no record of. */
export const missingMigrations = (files, recorded) => files.filter((f) => !recorded.includes(f));

/** What to do: `{ ok, message }`. `ok: false` stops the release. */
export async function checkLiveMigrations({ env, files, fetcher = fetch }) {
  if (env.VERCEL_ENV !== "production") return { ok: true, message: "not a production build, nothing to check" };
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: true, message: "WARNING: no database settings in this build, so its migrations weren't checked" };
  let recorded;
  try {
    const res = await fetcher(`${url.replace(/\/$/, "")}/rest/v1/_wonderjobs_migrations?select=name`, { headers: { apikey: key, accept: "application/json", ...(key.startsWith("sb_") ? {} : { authorization: `Bearer ${key}` }) }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`the database answered ${res.status}`);
    recorded = (await res.json()).map((r) => r.name);
    // Row-level security answers a key without rights with an empty list, which is not "nothing was ever run".
    if (!recorded.length) throw new Error("the list came back empty");
  } catch (e) {
    return { ok: true, message: `WARNING: migrations weren't checked (${e instanceof Error ? e.message : "unknown"})` };
  }
  const missing = missingMigrations(files, recorded);
  if (!missing.length) return { ok: true, message: `all ${files.length} migrations are on the live database` };
  return { ok: false, message: `STOPPED: this release needs database changes that haven't been run on the live database: ${missing.join(", ")}. Run them, add their names to public._wonderjobs_migrations, then redeploy.` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "supabase", "migrations");
  const r = await checkLiveMigrations({ env: process.env, files: migrationFiles(dir) });
  console[r.ok ? "log" : "error"](`[live-migrations] ${r.message}`);
  if (!r.ok) process.exit(1);
}
