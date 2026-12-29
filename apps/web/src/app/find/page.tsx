import type { Metadata } from "next";
import { VisitorShell } from "@/components/find/VisitorShell";
import { JobsVisitorFind } from "@/modules/jobs/components/VisitorFind";
import { brandMetadata } from "@/server/platform/brandMetadata";

export const dynamic = "force-static";

const META: Metadata = { title: "Find a job", description: "Search jobs from many sources in one place, each one named. No account needed.", alternates: { canonical: "/find" } };
export const generateMetadata = () => brandMetadata(META);

/** Find without an account (owner, 2026-12-29; open until 31 March 2027): Jobs first, the other modules one tap away. */
export default function PublicFindPage() {
  return (
    <VisitorShell module="jobs">
      <JobsVisitorFind />
    </VisitorShell>
  );
}
