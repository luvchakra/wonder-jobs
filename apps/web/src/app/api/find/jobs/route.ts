import { z } from "zod";
import { searchJobsAsVisitor } from "@/server/jobs/visitorSearch";
import { visitorSearch } from "@/server/visitorFind";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({ query: z.string().trim().max(120), places: z.array(z.string().max(80)).max(5) });

/** Jobs' search on the public /find page: for anyone, until 31 March 2027 (server/visitorFind.ts). Members search inside the app. */
export async function POST(req: Request) {
  return visitorSearch(req, Body, { module: "jobs", run: searchJobsAsVisitor });
}
