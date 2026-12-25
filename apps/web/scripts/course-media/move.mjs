/**
 * Copies the private course bucket to the bucket of the same name in WonderWorks' own Cloudflare account, then checks
 * every file (WJ-1410). Run by `.github/workflows/course-media-move.yml`.
 *
 *   ACCOUNT  the new account's ID (not a secret)
 *   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY  the new account's keys
 *   the old bucket is read with the app's own read-only key, from Admin → Platform keys
 *
 * It only reads the old bucket. In the new one it adds what is missing; a file already there with other contents stops
 * the run before anything is written. Nothing is ever deleted or replaced, so it can be run again at any time.
 */
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { OLD_ORIGIN, ORIGIN, bucket } from "./bucket.mjs";

/** The most the new bucket may hold (owner, 2026-12-25: 8 GB), inside Cloudflare's free 10 GB. */
export const MOVE_MAX_BYTES = 8e9;
const gb = (n) => `${(n / 1e9).toFixed(2)} GB`;
const md5 = (b) => createHash("md5").update(b).digest("hex");
const plain = (etag) => /^[0-9a-f]{32}$/.test(etag);

export function newOrigin(account) {
  const id = String(account ?? "").trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(id)) throw new Error("The Account ID must be 32 letters and digits (0-9, a-f)");
  const origin = `https://${id}.r2.cloudflarestorage.com`;
  if (origin === OLD_ORIGIN) throw new Error("That is the old account's ID");
  return origin;
}

async function each(items, work, many = 16) {
  const queue = [...items];
  await Promise.all(Array.from({ length: many }, async () => { for (let i; (i = queue.shift()) !== undefined; ) await work(i); }));
}

/** Whether two files hold the same bytes. An ETag that isn't an MD5 (a file sent in parts) is settled by reading. */
async function same(from, to, path, a, b) {
  if (a.size !== b.size) return false;
  const sum = async (store, f) => (plain(f.etag) ? f.etag : md5(await store.read(path)));
  const [x, y] = await Promise.all([sum(from, a), sum(to, b)]);
  return x === y;
}

export async function move(from, to, { max = MOVE_MAX_BYTES } = {}) {
  const [source, there] = await Promise.all([from.list(), to.list()]);
  if (!source.size) throw new Error("The old bucket looks empty, so nothing was copied");
  const todo = [...source.keys()].filter((p) => !there.has(p));
  const differs = [];
  await each([...source].filter(([p]) => there.has(p)), async ([p, f]) => { if (!(await same(from, to, p, f, there.get(p)))) differs.push(p); });
  if (differs.length) throw new Error(`Nothing was copied. Already in the new bucket with other contents: ${differs.slice(0, 20).join(", ")}`);
  let bytes = 0;
  for (const f of there.values()) bytes += f.size;
  for (const p of todo) bytes += source.get(p).size;
  if (!(bytes <= max)) throw new Error(`Nothing was copied. The new bucket would hold ${gb(bytes)}, over its limit of ${gb(max)}`);
  await each(todo, async (p) => {
    const { data, headers } = await from.get(p);
    const f = source.get(p);
    if (data.length !== f.size || (plain(f.etag) && md5(data) !== f.etag)) throw new Error(`${p}: the old bucket's file didn't arrive whole`);
    await to.put(p, data, { headers });
  });
  return { copied: todo.length, ...(await check(from, to)) };
}

/**
 * Node's fetch adds "cache-control: no-cache" to an upload that must not replace a file, and R2 keeps it. Files uploaded by
 * upload.mjs have always had it; it only makes a browser ask again, and each link is new anyway.
 */
const addedByFetch = (h, a, b) => h === "cache-control" && !a.headers[h] && b.headers[h] === "no-cache";

/** Compares the two buckets afresh: every file's name, size, contents and served headers. */
export async function check(from, to) {
  const [source, copy] = await Promise.all([from.list(), to.list()]);
  const wrong = [];
  /** Each way the served headers differ → how many files. */
  const differences = new Map();
  let bytes = 0;
  await each(source, async ([p, f]) => {
    bytes += f.size;
    const c = copy.get(p);
    if (!c) return void wrong.push(`${p} (missing)`);
    if (!(await same(from, to, p, f, c))) return void wrong.push(`${p} (contents)`);
    const [a, b] = await Promise.all([from.head(p), to.head(p)]);
    const names = [...new Set([...Object.keys(a.headers), ...Object.keys(b.headers)])].filter((h) => a.headers[h] !== b.headers[h] && !addedByFetch(h, a, b));
    if (!names.length) return;
    wrong.push(`${p} (headers)`);
    const how = names.map((h) => `${h}: ${a.headers[h] ?? "none"} → ${b.headers[h] ?? "none"}`).join("; ");
    differences.set(how, (differences.get(how) ?? 0) + 1);
  });
  if (wrong.length) {
    const count = (kind) => wrong.filter((w) => w.endsWith(`(${kind})`)).length;
    const first = [...wrong].sort((x, y) => Number(x.endsWith("(headers)")) - Number(y.endsWith("(headers)"))).slice(0, 10);
    const headers = [...differences].map(([how, n]) => `${n} × ${how}`).slice(0, 10);
    throw new Error(`${wrong.length} of ${source.size} files don't match: ${first.join(", ")}. Missing ${count("missing")}, contents ${count("contents")}, headers ${count("headers")}${headers.length ? ` [${headers.join(" | ")}]` : ""}`);
  }
  return { checked: source.size, bytes, extra: [...copy.keys()].filter((p) => !source.has(p)).length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const say = (level, title, text) => console.log(`::${level} title=${title}::${text}`);
  try {
    const origin = newOrigin(process.env.ACCOUNT);
    const id = process.env.R2_ACCESS_KEY_ID?.trim();
    const secret = process.env.R2_SECRET_ACCESS_KEY?.trim();
    if (!id || !secret) throw new Error("The repository secrets R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY aren't both set");
    const { createJiti } = await import("jiti");
    const jiti = createJiti(import.meta.url, { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } });
    const { platformEnv } = await jiti.import("../../src/server/jobslake/platformKeys.ts");
    const env = await platformEnv();
    const old = { id: env.COURSE_MEDIA_KEY_ID?.trim(), secret: env.COURSE_MEDIA_SECRET?.trim() };
    if (!old.id || !old.secret) throw new Error("The app's course video keys can't be read from Admin → Platform keys");
    const r = await move(bucket(old, { origin: OLD_ORIGIN }), bucket({ id, secret }, { origin }));
    say("notice", "result", `copied ${r.copied}; ${r.checked} files match in name, size, contents and headers, ${gb(r.bytes)}; ${r.extra} files only in the new bucket`);
    // The key the app plays videos with, which the admin sets apart from the one that copies.
    const app = { id: env.WW_COURSE_MEDIA_KEY_ID?.trim(), secret: env.WW_COURSE_MEDIA_SECRET?.trim() };
    if (!app.id || !app.secret) say("warning", "playback key", "not set yet in Admin → Platform keys");
    else {
      const seen = bucket(app, { origin: ORIGIN });
      const files = await seen.list();
      const film = [...files.keys()].find((p) => p.endsWith(".mp4"));
      const { data } = await seen.get(film);
      if (md5(data) !== files.get(film).etag) throw new Error(`The playback key read ${film} but it didn't arrive whole`);
      say("notice", "playback key", `works: it sees ${files.size} files and read a whole lesson`);
    }
  } catch (e) {
    say("error", "result", e.message);
    process.exitCode = 1;
  }
}
