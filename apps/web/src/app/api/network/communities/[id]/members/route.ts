import { hiringRoute } from "@/server/hiringRoute";
import { communityMembers, inviteCandidates } from "@/server/network/communities";
import { portfoliosOf } from "@/server/portfolio/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/**
 * Who is in the community (and, for its moderators who manage members, who asked to join, who's invited and who's
 * banned). ?invite=<words>: the caller's connections they could invite.
 */
export async function GET(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const invite = new URL(req.url).searchParams.get("invite");
  return hiringRoute(req, async (s) => {
    if (invite !== null) return { people: await inviteCandidates(s, id, invite.slice(0, 80)) };
    const all = await communityMembers(s, id);
    // Each member's portfolio, when this viewer may open it.
    const pages = await portfoliosOf(s, all.members.map((m) => m.member.id));
    return { ...all, members: all.members.map((m) => (pages.has(m.member.id) ? { ...m, portfolio: pages.get(m.member.id) } : m)) };
  });
}
