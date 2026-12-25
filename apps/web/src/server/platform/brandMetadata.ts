import type { Metadata } from "next";
import { branded } from "@/lib/brand/current";
import { loadBrand } from "./brand";

const walk = (v: unknown): unknown => {
  if (typeof v === "string") return branded(v);
  if (Array.isArray(v)) return v.map(walk);
  // Plain objects only: a URL or a date stays as it is.
  if (v && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  return v;
};

/** A page's own title and description, under the branding's name. Not for a page titled with what someone else wrote. */
export async function brandMetadata(meta: Metadata): Promise<Metadata> {
  await loadBrand();
  return walk(meta) as Metadata;
}
