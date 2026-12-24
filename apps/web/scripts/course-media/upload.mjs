/**
 * Opens the sealed files of a `media/skillup-*` branch and puts them in the private course bucket. Run by
 * `.github/workflows/course-media.yml`:  node upload.mjs <sealed folder>
 *
 * New files are added and files already there are left alone. A file that differs from the bucket's stops the whole
 * upload before anything is written, unless the branch lists it in REPLACE. Nothing is ever deleted.
 * An upload that would take the bucket over MAX_BYTES also stops before anything is written.
 * With no sealed files it only checks the keys and says the public key to seal with.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { keyPairFrom, open } from "./box.mjs";
import { bucket } from "./bucket.mjs";

/** `<course>/<file>`, plain characters only. */
export const PATH = /^[a-z0-9][a-z0-9-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
/**
 * The most this bucket may hold (owner, 2026-12-24: nothing may cost money without asking). Cloudflare stores 10 GB free for the
 * whole account, shared with the owner's other apps, whose use this job can't see. Raise it only when the owner agrees.
 */
export const MAX_BYTES = 3e9;
const gb = (n) => `${(n / 1e9).toFixed(2)} GB`;
const md5 = (b) => createHash("md5").update(b).digest("hex");

export function sealedPaths(dir) {
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => !f.isDirectory());
  return files
    .map((f) => ({ f, path: join(f.parentPath, f.name).slice(join(dir, "/").length) }))
    .filter(({ path }) => path !== "REPLACE")
    .map(({ f, path }) => {
      if (!f.isFile() || !path.endsWith(".box") || !PATH.test(path.slice(0, -4))) throw new Error(`${path}: only sealed course files belong on this branch`);
      return path.slice(0, -4);
    })
    .sort();
}

export async function upload(dir, pair, store, { max = MAX_BYTES } = {}) {
  const paths = sealedPaths(dir);
  const listed = join(dir, "REPLACE");
  const replace = new Set(existsSync(listed) ? readFileSync(listed, "utf8").split("\n").map((l) => l.trim()).filter(Boolean) : []);
  const there = await store.list();
  const todo = [];
  const differs = [];
  let same = 0;
  let bytes = 0;
  for (const f of there.values()) bytes += f.size;
  for (const path of paths) {
    const data = open(pair, path, readFileSync(join(dir, `${path}.box`)));
    const old = there.get(path);
    if (old) {
      // A file sent in parts has an ETag that isn't its MD5, so it's compared by reading it.
      if ((old.etag.includes("-") ? md5(await store.read(path)) : old.etag) === md5(data)) {
        same++;
        continue;
      }
      if (!replace.has(path)) differs.push(path);
    }
    todo.push({ path, replace: Boolean(old) });
    bytes += data.length - (old?.size ?? 0);
  }
  if (differs.length) throw new Error(`Nothing was uploaded. Already in the bucket with other contents: ${differs.join(", ")}. Seal again with --replace to replace them`);
  // Written so that a size the bucket didn't give (NaN) also stops the upload.
  if (todo.length && !(bytes <= max)) throw new Error(`Nothing was uploaded. The bucket would hold ${gb(bytes)}, over its limit of ${gb(max)}. Ask the owner before raising MAX_BYTES: storage past Cloudflare's free 10 GB is charged`);
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let t; (t = queue.shift()); ) await store.put(t.path, open(pair, t.path, readFileSync(join(dir, `${t.path}.box`))), { replace: t.replace });
    }),
  );
  const after = todo.length ? await store.list() : there;
  const missing = paths.filter((p) => !after.has(p));
  if (missing.length) throw new Error(`Not in the bucket after the upload: ${missing.join(", ")}`);
  const replaced = todo.filter((t) => t.replace).length;
  return { added: todo.length - replaced, replaced, same, total: after.size, bytes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const say = (level, title, text) => console.log(`::${level} title=${title}::${text}`);
  try {
    const id = process.env.COURSE_MEDIA_WRITE_KEY_ID?.trim();
    const secret = process.env.COURSE_MEDIA_WRITE_SECRET?.trim();
    if (!id || !secret) throw new Error("The repository secrets COURSE_MEDIA_WRITE_KEY_ID and COURSE_MEDIA_WRITE_SECRET aren't both set");
    const pair = keyPairFrom(secret);
    say("notice", "public key", pair.publicKey);
    const r = await upload(process.argv[2] ?? "sealed", pair, bucket({ id, secret }));
    say("notice", "result", `added ${r.added}, replaced ${r.replaced}, already there ${r.same}, files in bucket ${r.total}, ${gb(r.bytes)} of ${gb(MAX_BYTES)}`);
  } catch (e) {
    say("error", "result", e.message);
    process.exitCode = 1;
  }
}
