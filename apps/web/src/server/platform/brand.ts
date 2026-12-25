/**
 * The product's branding (domain/platform/brand.ts), kept under the platform tenant in the state store like the look.
 * Only platform admins write it; every page, email and file reads it. It holds no one's data.
 *
 * Read through Next's data cache with a tag: every page made from it is remade when it changes, and nothing asks the
 * database for it in between. An uploaded picture is a second document, so reading the name never loads it.
 */
import { createHash } from "node:crypto";
import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { cleanBrand, type BrandConfig, type BrandImage } from "@/domain/platform/brand";
import { currentBrand, setCurrentBrand } from "@/lib/brand/current";
import { PLATFORM_TENANT } from "@/server/billing/plansConfig";
import { stateStore } from "@/server/state";

const KEY = "wj.brand";
const FILES = "wj.brandfiles";
const TAG = "brand";
const DAY = 86_400;
/** How long a server trusts what it read, for work that isn't a page (emails, notifications). */
const FRESH_MS = 60_000;

export const BRAND_PICTURES = ["logo", "logoDark", "icon"] as const;
export type BrandPicture = (typeof BRAND_PICTURES)[number];
/** After the browser has resized it (Admin → Settings → Branding), a picture is far below this. */
export const PICTURE_MAX_BYTES = 300_000;

let readAt = 0;
const readConfig = async () => cleanBrand((await stateStore.get(PLATFORM_TENANT, KEY))?.state);
const readFiles = async () => ((await stateStore.get(PLATFORM_TENANT, FILES))?.state ?? {}) as Partial<Record<BrandPicture, string>>;

/** Through the data cache where there is one: not at start-up, in a script or in a unit test, where Next has none to give. */
async function cached<T>(name: string, read: () => Promise<T>): Promise<T> {
  let asked = false;
  try {
    return await unstable_cache(
      () => {
        asked = true;
        return read();
      },
      ["brand", name],
      { tags: [TAG], revalidate: DAY },
    )();
  } catch (e) {
    if (asked) throw e;
    return read();
  }
}

/** The branding in force, and what `currentBrand()` answers from now on. One that can't be read leaves the last one known. */
export async function loadBrand(): Promise<BrandConfig> {
  try {
    setCurrentBrand(await cached("config", readConfig));
    readAt = Date.now();
  } catch (e) {
    console.error(`[brand] unreadable, keeping the last known: ${e instanceof Error ? e.message : "unknown"}`);
  }
  return currentBrand();
}

/** For emails and notifications: reads again only when this server hasn't in the last minute. */
export const freshBrand = async () => (Date.now() - readAt < FRESH_MS ? currentBrand() : loadBrand());

/** At start-up (instrumentation.ts), straight from the store. A slow database never holds a server back. */
export async function startWithBrand(): Promise<void> {
  const read = readConfig().then(
    (b) => {
      setCurrentBrand(b);
      readAt = Date.now();
    },
    () => undefined,
  );
  await Promise.race([read, new Promise((r) => setTimeout(r, 1500))]);
}

/** An uploaded picture's bytes, or null when there is none. */
export async function brandPicture(which: BrandPicture): Promise<Buffer | null> {
  const files = await cached("files", readFiles);
  return files[which] ? Buffer.from(files[which], "base64") : null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** What an upload is, read from its own bytes, or why it can't be used. The page always sends a PNG it drew itself, so an SVG's scripts never get here. */
export function readPicture(which: BrandPicture, base64: string): { ok: true; image: BrandImage; base64: string } | { ok: false; problem: string } {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > PICTURE_MAX_BYTES) return { ok: false, problem: "That picture is too large. Use a simpler or smaller one." };
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(PNG)) return { ok: false, problem: "That file isn't a picture this page can use." };
  const w = bytes.readUInt32BE(16);
  const h = bytes.readUInt32BE(20);
  if (w < 1 || h < 1 || w > 2000 || h > 2000) return { ok: false, problem: "That picture's size can't be used." };
  if (which === "icon" && w !== h) return { ok: false, problem: "The icon must be square." };
  return { ok: true, image: { v: createHash("sha256").update(bytes).digest("hex").slice(0, 12), w, h }, base64: bytes.toString("base64") };
}

export interface BrandChange {
  /** Every text, colour and switch, as the form has them: one left out goes back to the built-in. */
  fields: Record<string, unknown>;
  /** A PNG in base64 to use from now on, or null to take the picture away. One not named stays. */
  pictures: Partial<Record<BrandPicture, string | null>>;
}

export async function saveBrand(change: BrandChange, actor: string): Promise<{ ok: true; brand: BrandConfig } | { ok: false; problem: string }> {
  const before = await readConfig();
  const images: Partial<Record<BrandPicture, BrandImage>> = {};
  const files = BRAND_PICTURES.some((p) => change.pictures[p] !== undefined) ? { ...(await readFiles()) } : null;
  for (const p of BRAND_PICTURES) {
    const sent = change.pictures[p];
    if (sent === undefined) images[p] = before[p];
    else if (sent === null) delete files![p];
    else {
      const read = readPicture(p, sent);
      if (!read.ok) return read;
      images[p] = read.image;
      files![p] = read.base64;
    }
  }
  const brand = cleanBrand({ ...change.fields, ...images, updatedAt: new Date().toISOString(), updatedBy: actor });
  // The picture first: a name is never saved pointing at one that isn't there.
  if (files) await stateStore.put(PLATFORM_TENANT, FILES, files);
  await stateStore.put(PLATFORM_TENANT, KEY, brand);
  setCurrentBrand(brand);
  readAt = Date.now();
  revalidateTag(TAG, { expire: 0 });
  // Pages made before anything was set never read the tag's data; this remakes them all.
  revalidatePath("/", "layout");
  return { ok: true, brand };
}
