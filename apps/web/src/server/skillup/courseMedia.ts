import { createHash, createHmac } from "node:crypto";
import { platformEnv } from "@/server/jobslake/platformKeys";
import { COURSE_MEDIA_BUCKET, COURSE_MEDIA_ORIGIN } from "@/domain/skills/courseMedia";

/**
 * The private Cloudflare R2 bucket holding WonderWorks' course videos (owner, 2026-12-23). Nothing in it is public: the
 * server signs a link to one file for a signed-in member who may open that course. The two keys are set in
 * Admin → Keys (Course videos) and should be read-only for this bucket.
 */
export interface MediaKeys {
  id: string;
  secret: string;
}

/** A lesson's link outlasts watching it, with pauses; a copied one soon stops working. */
export const LINK_SECONDS = 2 * 60 * 60;

/** The bucket's keys, or null while they aren't set. */
export async function mediaKeys(): Promise<MediaKeys | null> {
  const env = await platformEnv();
  const id = env.WW_COURSE_MEDIA_KEY_ID?.trim();
  const secret = env.WW_COURSE_MEDIA_SECRET?.trim();
  return id && secret ? { id, secret } : null;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const hmac = (k: string | Buffer, s: string) => createHmac("sha256", k).update(s).digest();
const enc = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** A link to one file that works without the keys for `seconds` (AWS Signature Version 4, in the query). */
export function signedUrl(keys: MediaKeys, path: string, { method = "GET", seconds = LINK_SECONDS, now = new Date() }: { method?: "GET" | "HEAD"; seconds?: number; now?: Date } = {}): string {
  const at = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${at.slice(0, 8)}/auto/s3/aws4_request`;
  const host = new URL(COURSE_MEDIA_ORIGIN).host;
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
  return `${COURSE_MEDIA_ORIGIN}${uri}?${query}&X-Amz-Signature=${hmac(key, toSign).toString("hex")}`;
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
export const lessonFilm = (keys: MediaKeys, base: string) => mediaFile(keys, `${base}.mp4`);

/** One whole file of the bucket's, for the server's own use; null when it can't be had. */
export async function mediaFile(keys: MediaKeys, path: string): Promise<Buffer | null> {
  try {
    const r = await fetch(signedUrl(keys, path, { seconds: 60 }), { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!r.ok || Number(r.headers.get("content-length") ?? 0) > MAX_FILM_BYTES) return null;
    return Buffer.from(await r.arrayBuffer());
  } catch {
    return null;
  }
}
