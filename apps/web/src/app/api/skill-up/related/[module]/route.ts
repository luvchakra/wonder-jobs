import { NextResponse } from "next/server";
import { relatedJobs } from "@/server/skillup/relatedJobs";

export const runtime = "nodejs";
// Made when first asked for and kept three hours for everyone, as often as new listings are collected; remade sooner when
// a listing is hidden (server/moderation.ts). Nothing in it is anyone's data. A read that fails is never kept: the last
// answer stays.
export const dynamic = "force-static";
export const revalidate = 10_800;
export const maxDuration = 60;
export const generateStaticParams = () => [];

/** GET /api/skill-up/related/jobs: each subject's jobs, for the slim rows on Skill Up, in Communities and on Find. The listings are those /find shows anyone. */
export async function GET(_: Request, { params }: { params: Promise<{ module: string }> }) {
  if ((await params).module !== "jobs") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const topics = await relatedJobs();
  // No job on any subject means no listings have been collected yet: not an answer to keep for hours.
  if (!Object.keys(topics).length) throw new Error("No listings to relate yet");
  return NextResponse.json({ topics });
}
