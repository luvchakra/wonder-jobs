import { hiringRoute } from "@/server/hiringRoute";
import { relatedTo } from "@/server/network/related";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ?q= (a search's words) &topics=a,b (a course's) &module= &course= (its slug): the communities that fit, and the discussions about that course. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const get = (k: string, n: number) => (p.get(k) ?? "").slice(0, n);
  return hiringRoute(req, (s) => relatedTo(s, { q: get("q", 100), topics: get("topics", 200).split(",").filter(Boolean), module: get("module", 20), course: get("course", 80) }));
}
