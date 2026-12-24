import { gatewayCursorSecret } from "./secrets";
import { MODULES, searchPlan, type GatewayListing } from "../../../../data-gateway/src/core.mjs";
import { sourceCountry, withCountry } from "../../../../data-gateway/src/handler.mjs";
import { hostedGateway } from "./index";

/**
 * What the gateway holds for one module, for that module's own search in this app (e.g. Events' outside events):
 * only active sources that cover the module, unexpired, matching the words and places given, newest first. Read in
 * process with WorksLake's own rights (no key needed); the module decides how to show each one, and shows its source.
 */
export async function gatewayListings(module: string, input: { query?: string; places?: string[]; limit?: number; /** Rows to skip, to read the next page of a search. */ offset?: number; /** Only these sources' listings, each named as its listings name it (`sourceName`, a source's `attribution`): a module that shows each source on its own reads each on its own, so a large source never crowds a small one out of the page. */ sourceNames?: string[]; /** As `sourceNames`, for a family of sources recognised by a rule (one definition per trade). */ sourceMatch?: (name: string) => boolean } = {}): Promise<{ configured: boolean; results: GatewayListing[]; sources: { id: string; name: string; count: number }[]; /** How many active sources this read could draw on: none means nothing is being collected, not that nothing matched. */ active?: number }> {
  const hosted = hostedGateway();
  const secret = gatewayCursorSecret();
  if (!hosted || !secret || !MODULES.includes(module)) return { configured: !!hosted, results: [], sources: [] };
  const internal = { id: "in-app", consumerId: "workslake", scopes: [`read:${module}`] };
  const plan = await hosted.store.read((s) => {
    const p = searchPlan(s, internal, { module, query: input.query ?? "", locations: input.places ?? [], limit: Math.min(100, input.limit ?? 50) }, secret);
    if (!input.sourceNames?.length && !input.sourceMatch) return p;
    const wanted = (name: string) => !!input.sourceNames?.includes(name) || !!input.sourceMatch?.(name);
    const named = new Set(s.sources.filter((x) => wanted(String(x.attribution ?? ""))).map((x) => x.id));
    return { ...p, sourceIds: p.sourceIds.filter((id) => named.has(id)) };
  });
  const offset = Number.isInteger(input.offset) && input.offset! > 0 ? Math.min(input.offset!, 100_000) : plan.offset;
  const rows = (await hosted.store.listings.search({ ...plan, offset })).rows;
  // Each place with its source's country, as the WorksLake API gives it (owner, 2026-11-02: country on every card).
  const countries = await hosted.store.read((s) => new Map(s.sources.map((x) => [x.id, sourceCountry(x)])));
  const r = { results: rows.map((l) => ({ ...l, location: withCountry(l.location, countries.get(l.sourceId) ?? null) })) };
  const counts = new Map<string, { id: string; name: string; count: number }>();
  for (const l of r.results) {
    const c = counts.get(l.sourceId) ?? { id: l.sourceId, name: l.sourceName, count: 0 };
    c.count++;
    counts.set(l.sourceId, c);
  }
  return { configured: true, results: r.results, sources: [...counts.values()], active: plan.sourceIds.length };
}
