import { createHash, createHmac } from "node:crypto";
import { platformEnv } from "@/server/jobslake/platformKeys";
import { COURSE_MEDIA_BUCKET, COURSE_MEDIA_OLD_ORIGIN, COURSE_MEDIA_ORIGIN } from "@/domain/skills/courseMedia";

/**
 * The private Cloudflare R2 bucket holding WonderWorks' course videos (owner, 2026-12-23). Nothing in it is public: the
 * server signs a link to one file for a signed-in member who may open that course. The two keys are set in
 * Admin → Keys (Course videos) and should be read-only for this bucket.
 */
export interface MediaKeys {
  id: string;
  secret: string;
  /** The account the keys belong to; WonderWorks' own when left out. */
  origin?: string;
}

/** A lesson's link outlasts watching it, with pauses; a copied one soon stops working. */
export const LINK_SECONDS = 2 * 60 * 60;

/** A small file that is always in the bucket, asked for to see whether a key works. */
const PROBE = "upload-test/readme.txt";
let probe: { id: string; secret: string; ok: boolean; at: number } | null = null;

/** Whether the new account's keys open the bucket. A yes is kept while the keys stay the same, a no for a minute. */
async function opens(keys: MediaKeys, now = Date.now()): Promise<boolean> {
  if (probe && probe.id === keys.id && probe.secret === keys.secret && (probe.ok || now - probe.at < 60_000)) return probe.ok;
  const ok = await fetch(signedUrl(keys, PROBE, { method: "HEAD", seconds: 60 }), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(5000) })
    .then((r) => r.ok)
    .catch(() => false);
  if (!ok) console.warn("[course media] the new account's key doesn't open the bucket");
  probe = { id: keys.id, secret: keys.secret, ok, at: now };
  return ok;
}

/**
 * The bucket's keys, or null while they aren't set. The new account's are used once both are set and open its bucket;
 * until then the old account's, so a missing or mistyped key never stops the lessons (WJ-1411).
 */
export async function mediaKeys(): Promise<MediaKeys | null> {
  const env = await platformEnv();
  const pair = (idName: string, secretName: string, origin: string): MediaKeys | null => {
    const id = env[idName]?.trim();
    const secret = env[secretName]?.trim();
    return id && secret ? { id, secret, origin } : null;
  };
  const current = pair("WW_COURSE_MEDIA_KEY_ID", "WW_COURSE_MEDIA_SECRET", COURSE_MEDIA_ORIGIN);
  const old = pair("COURSE_MEDIA_KEY_ID", "COURSE_MEDIA_SECRET", COURSE_MEDIA_OLD_ORIGIN);
  if (current && old) return (await opens(current)) ? current : old;
  return current ?? old;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const hmac = (k: string | Buffer, s: string) => createHmac("sha256", k).update(s).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** A link to one file that works without the keys for `seconds` (AWS Signature Version 4, in the query). */
export function signedUrl(keys: MediaKeys, path: string, { method = "GET", seconds = LINK_SECONDS, now = new Date() }: { method?: "GET" | "HEAD"; seconds?: number; now?: Date } = {}): string {
  const at = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${at.slice(0, 8)}/auto/s3/aws4_request`;
  const origin = keys.origin ?? COURSE_MEDIA_ORIGIN;
  const host = new URL(origin).host;
  const uri = `/${COURSE_MEDIA_BUCKET}/${path.split("/").map(enc).join("/")}`;
  const query = Object.entries({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${keys.id}/${scope}`,
    "X-Amz-Date": at,
    "X-Amz-Expires": String(seconds),
    "X-Amz-SignedHeaders": "host",
  })
    .map(([k, v]) => `${enc(k)}=${enc(v)}`)
    .join("&");
  const request = [method, uri, query, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", at, scope, sha(request)].join("\n");
  const key = ["auto", "s3", "aws4_request"].reduce<Buffer>((k, part) => hmac(k, part), hmac(`AWS4${keys.secret}`, at.slice(0, 8)));
  return `${origin}${uri}?${query}&X-Amz-Signature=${hmac(key, toSign).toString("hex")}`;
}

export type LessonMedia = { ok: true; url: string; captions: string | null } | { ok: false; reason: "missing" | "refused" | "unreachable" };

/** One lesson's link and captions, after checking that the video is in the bucket. */
export async function lessonMedia(keys: MediaKeys, base: string): Promise<LessonMedia> {
  try {
    const [video, vtt] = await Promise.all([
      fetch(signedUrl(keys, `${base}.mp4`, { method: "HEAD", seconds: 60 }), { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000) }),
      fetch(signedUrl(keys, `${base}.vtt`, { seconds: 60 }), { cache: "no-store", signal: AbortSignal.timeout(8000) })
        .then((r) => (r.ok ? r.text() : null))
        .catch(() => null),
    ]);
    if (video.status === 404) return { ok: false, reason: "missing" };
    if (!video.ok) return { ok: false, reason: "refused" };
    return { ok: true, url: signedUrl(keys, `${base}.mp4`), captions: vtt?.startsWith("WEBVTT") ? vtt : null };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/** The largest video taken into memory for its sound; a lesson is a few minutes and a few megabytes. */
const MAX_FILM_BYTES = 80 * 1024 * 1024;

/** One lesson's whole video, for the server's own use; null when it can't be had. */
export async function lessonFilm(keys: MediaKeys, base: string): Promise<Buffer | null> {
  try {
    const r = await fetch(signedUrl(keys, `${base}.mp4`, { seconds: 60 }), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > MAX_FILM_BYTES) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
}
