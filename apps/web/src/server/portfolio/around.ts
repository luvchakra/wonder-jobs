import { mayOpen } from "@/domain/network/network";
import type { PreviewAround } from "@/domain/portfolio/portfolio";
import { topicsOf } from "@/domain/skills/courseCatalogue";
import type { Session } from "../auth";
import { profiles } from "../network/network";
import { coursesOpenTo, coursesOpenToAll } from "../skillup/catalogue";

/** What a page can lead to in Skill Up: courses with a public page, and topics with a course this viewer could open. */
export async function coursesAround(viewer: Session | null): Promise<{ courses: string[]; topics: string[] }> {
  const [open, theirs] = await Promise.all([coursesOpenToAll().catch(() => null), viewer ? coursesOpenTo(viewer).catch(() => null) : null]);
  return { courses: (open ?? []).map((c) => c.slug), topics: topicsOf((viewer ? theirs : open) ?? []).map((t) => t.id) };
}

/** The same for the owner's own preview, and where each kind of visitor would be led to them. */
export async function previewAround(s: Session): Promise<PreviewAround> {
  const [mine, anyone, net] = await Promise.all([coursesAround(s), coursesAround(null), profiles().one({ tenant_id: s.tenantId }).catch(() => undefined)]);
  return {
    courses: anyone.courses,
    topics: { anyone: anyone.topics, member: mine.topics },
    ...(net ? { networkId: { ...(mayOpen(net.find_by, "none") ? { others: net.public_id } : {}), connections: net.public_id } } : {}),
  };
}
