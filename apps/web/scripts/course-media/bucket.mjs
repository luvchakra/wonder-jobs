/** The private course bucket, for the upload workflow: list, read and put. It has no delete, on purpose. */
import { createHash, createHmac } from "node:crypto";

/** The same place the app reads from (`domain/skills/courseMedia.ts`; a test keeps the two equal). */
export const ORIGIN = "https://8a1b11f72e8a6bcdeb33757971f4bb39.r2.cloudflarestorage.com";
/** The account the files moved from (WJ-1410), read by move.mjs only. */
export const OLD_ORIGIN = "https://b894268132173e18d6dcd735bb6f7f84.r2.cloudflarestorage.com";
export const BUCKET = "skillup-courses-media-apac";

const TYPES = { mp4: "video/mp4", vtt: "text/vtt", json: "application/json", pdf: "application/pdf", csv: "text/csv", txt: "text/plain", zip: "application/zip", gz: "application/gzip" };
export const typeOf = (path) => TYPES[path.split(".").pop()] ?? "application/octet-stream";

const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (k, s) => createHmac("sha256", k).update(s).digest();

/** A link that works without the keys for `seconds` (AWS Signature Version 4, in the query). */
export function sign(keys, method, path, { query = {}, seconds = 600, now = new Date(), origin = ORIGIN } = {}) {
  const at = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const scope = `${at.slice(0, 8)}/auto/s3/aws4_request`;
  const uri = `/${BUCKET}${path ? `/${path.split("/").map(enc).join("/")}` : ""}`;
  const q = Object.entries({ ...query, "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": `${keys.id}/${scope}`, "X-Amz-Date": at, "X-Amz-Expires": String(seconds), "X-Amz-SignedHeaders": "host" })
    .map(([k, v]) => [enc(k), enc(v)])
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map((p) => p.join("="))
    .join("&");
  const request = [method, uri, q, `host:${new URL(origin).host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", at, scope, createHash("sha256").update(request).digest("hex")].join("\n");
  const key = [at.slice(0, 8), "auto", "s3", "aws4_request"].reduce(hmac, `AWS4${keys.secret}`);
  return `${origin}${uri}?${q}&X-Amz-Signature=${hmac(key, toSign).toString("hex")}`;
}

const unxml = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}>([^<]*)</${name}>`)); return m ? unxml(m[1]) : null; };

/** What a browser is told about a file, which a copy must keep. */
const SERVED = ["content-type", "cache-control", "content-disposition", "content-language"];
const servedWith = (r) => Object.fromEntries(SERVED.map((h) => [h, r.headers.get(h)]).filter(([, v]) => v));

export function bucket(keys, { origin = ORIGIN, fetch: get = fetch, wait = 1500 } = {}) {
  /** Tries again when the network or the store fails; an answer such as "refused" is final. */
  async function ask(method, path, { query, headers, body } = {}) {
    for (let n = 1; ; n++) {
      try {
        const r = await get(sign(keys, method, path, { query, origin }), { method, headers, body, signal: AbortSignal.timeout(120_000) });
        if (r.status < 500 || n === 4) return r;
      } catch (e) {
        if (n === 4) throw new Error(`The bucket can't be reached: ${e.cause?.code ?? e.name}`);
      }
      await new Promise((done) => setTimeout(done, wait * n));
    }
  }
  const must = (r, what) => {
    if (!r.ok) throw new Error(`${what}: the bucket answered ${r.status}${r.status === 403 ? " (the key needs Object Read & Write on this bucket)" : ""}`);
    return r;
  };
  return {
    /** Every file in the bucket: path → its ETag and size. */
    async list() {
      const all = new Map();
      for (let token = null; ; ) {
        const xml = await must(await ask("GET", "", { query: { "list-type": "2", ...(token ? { "continuation-token": token } : {}) } }), "Listing").text();
        for (const [, c] of xml.matchAll(/<Contents>(.*?)<\/Contents>/gs)) all.set(tag(c, "Key"), { etag: (tag(c, "ETag") ?? "").replace(/"/g, ""), size: Number(tag(c, "Size")) });
        token = tag(xml, "IsTruncated") === "true" ? tag(xml, "NextContinuationToken") : null;
        if (!token) return all;
      }
    },
    /** One file with the headers it is served with. */
    async get(path) {
      const r = must(await ask("GET", path), path);
      return { data: Buffer.from(await r.arrayBuffer()), headers: servedWith(r) };
    },
    async head(path) {
      const r = must(await ask("HEAD", path), path);
      return { size: Number(r.headers.get("content-length")), headers: servedWith(r) };
    },
    async read(path) {
      return Buffer.from(await must(await ask("GET", path), path).arrayBuffer());
    },
    /** Without `replace`, the bucket itself refuses a path that already holds a file. */
    async put(path, data, { replace = false, headers = {} } = {}) {
      must(await ask("PUT", path, { body: data, headers: { "content-type": typeOf(path), ...headers, ...(replace ? {} : { "if-none-match": "*" }) } }), path);
    },
  };
}
