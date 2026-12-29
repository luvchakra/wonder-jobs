"use client";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, UsersRound } from "lucide-react";
import type { Community } from "@/domain/network/communities";
import { communityTopics, isTopic } from "@/domain/network/topics";
import type { InterestId } from "@/domain/skills/courses";
import { placeRows } from "@/domain/skills/relatedJobs";
import { communityApi } from "@/services/network/client";
import { PageHeader } from "@/wonderworks/chrome/PageHeader";
import { Button } from "@/components/common/Button";
import { Input } from "@/components/common/Input";
import { EmptyState, PageLoading } from "@/components/common/States";
import { toast } from "@/components/feedback/Toast";
import { CommunityAvatar, CommunitySheet, ModuleChip, PrivacyChip } from "@/components/network/community";
import { RelatedRow, useMyCourses, useOpenCourses, useRelatedJobs } from "@/components/skillup/RelatedRow";
import { useSelectedModule } from "@/wonderworks/chrome/useModuleNav";

/**
 * Communities (owner, 2026-11-22): the member's own first, with what's new in each, then public ones to discover.
 * One search box, one New community button.
 */
export default function CommunitiesPage() {
  const router = useRouter();
  // Browsing from a module, communities about it come first in Discover.
  const selected = useSelectedModule();
  const [data, setData] = useState<{ mine: Community[]; discover: Community[] } | null>(null);
  const [failed, setFailed] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  // From a course nobody has a community for yet: New community opens with its topic (`?new=<topic>`).
  const [topic, setTopic] = useState("");
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("new");
    if (!isTopic(t)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the address the page was opened with
    setTopic(t);
    setCreating(true);
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  const load = useCallback((words = "") => {
    communityApi
      .list(words, selected)
      .then(setData)
      .catch((e) => setFailed((e as Error).message));
  }, [selected]);
  useEffect(() => load(), [load]);

  // Jobs and courses on a community's subject, under some of them (owner, 2026-12-29: "after every 2, 3, 4 … don't make it
  // look too cluttered"). The subject is worked out here, in the browser; nothing about a community is sent or kept.
  const jobsOn = useRelatedJobs();
  const courses = useOpenCourses();
  const mine = useMyCourses();
  const coursesOn = useCallback((t: InterestId) => (courses ?? []).filter((c) => c.interests[0] === t && !mine.includes(c.slug)).slice(0, 2), [courses, mine]);
  const rows = useMemo(() => {
    const used = new Set<InterestId>();
    const has = (t: InterestId) => jobsOn(t).length > 0 || coursesOn(t).length > 0;
    const place = (list: Community[], gaps: number[]) => placeRows(list.map(communityTopics), { has, gaps, max: 2, used });
    return { mine: place(data?.mine ?? [], [3, 4]), discover: place(data?.discover ?? [], [4, 3]) };
  }, [data, jobsOn, coursesOn]);
  const row = (t: InterestId) => <RelatedRow topic={t} courses={coursesOn(t)} />;

  if (failed) return <EmptyState page icon={<UsersRound className="size-6" aria-hidden />} title="Communities are unavailable" body={failed} action={{ label: "My network", href: "/app/network" }} />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Communities"
        back={{ href: "/app/network", label: "My network" }}
        actions={
          <Button onClick={() => setCreating(true)} icon={<Plus className="size-4" aria-hidden />}>
            New community
          </Button>
        }
      />
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          load(q.trim());
        }}
      >
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search communities" aria-label="Search communities" className="min-w-0 flex-1" />
        <Button type="submit" variant="outline" icon={<Search className="size-4" aria-hidden />}>
          Search
        </Button>
      </form>
      {data === null ? (
        <PageLoading rows={3} />
      ) : (
        <>
          {data.mine.length > 0 && (
            <section className="mb-6">
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">Yours</h2>
              <div className="flex flex-col gap-3">
                {cut(data.mine, rows.mine).map(({ list, topic }) => (
                  <Fragment key={list[0].id}>
                    <ul className="overflow-hidden rounded-[16px] border border-line bg-surface">
                      {list.map((c) => (
                        <Row key={c.id} c={c} />
                      ))}
                    </ul>
                    {topic && row(topic)}
                  </Fragment>
                ))}
              </div>
            </section>
          )}
          <section>
            <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-ink-3">{q.trim() ? "Found" : "Discover"}</h2>
            {data.discover.length ? (
              <ul className="grid grid-flow-row-dense gap-2.5 sm:grid-cols-2">
                {data.discover.map((c, i) => (
                  <Fragment key={c.id}>
                    <li>
                    <Link href={`/app/network/communities/${c.id}`} className="flex h-full flex-col gap-2 rounded-[16px] border border-line bg-surface p-3.5 transition-colors hover:border-brand-200 hover:bg-bg-soft">
                      <span className="flex items-center gap-3">
                        <CommunityAvatar c={c} size={40} />
                        <span className="min-w-0">
                          <span data-as-written="" className="block truncate text-[14.5px] font-semibold text-ink">{c.name}</span>
                          <span className="block text-[12px] text-ink-3">
                            {c.members} member{c.members === 1 ? "" : "s"} · {c.discussions} discussion{c.discussions === 1 ? "" : "s"}
                          </span>
                        </span>
                      </span>
                      {c.about && <span data-as-written="" className="line-clamp-2 text-[13px] text-ink-2">{c.about}</span>}
                      <span className="flex flex-wrap items-center gap-2">
                        <PrivacyChip c={c} />
                        <ModuleChip module={c.module} />
                      </span>
                    </Link>
                  </li>
                  {rows.discover.has(i) && <li className="min-w-0 py-0.5 sm:col-span-2">{row(rows.discover.get(i)!)}</li>}
                  </Fragment>
                ))}
              </ul>
            ) : (
              <p className="rounded-[16px] border border-line bg-surface p-4 text-[13px] text-ink-3">{q.trim() ? `No community matches “${q.trim()}”. Start one with New community.` : "No other communities yet. Start the first with New community."}</p>
            )}
          </section>
        </>
      )}
      {creating && (
        <CommunitySheet
          topic={topic}
          onClose={() => setCreating(false)}
          save={async (input) => {
            const { community } = await communityApi.create(input);
            toast.success("Community created", "Invite people by sharing it, or start the first discussion.");
            router.push(`/app/network/communities/${community.id}`);
          }}
        />
      )}
    </div>
  );
}

/** The list in parts, each ending where a row goes. */
function cut(list: Community[], rows: Map<number, InterestId>): { list: Community[]; topic?: InterestId }[] {
  const parts: { list: Community[]; topic?: InterestId }[] = [];
  let from = 0;
  list.forEach((_, i) => {
    if (!rows.has(i) && i < list.length - 1) return;
    parts.push({ list: list.slice(from, i + 1), topic: rows.get(i) });
    from = i + 1;
  });
  return parts;
}

function Row({ c }: { c: Community }) {
  return (
    <li className="border-b border-line last:border-0">
      <Link href={`/app/network/communities/${c.id}`} className="flex items-center gap-3 px-3.5 py-3 hover:bg-bg-soft">
        <CommunityAvatar c={c} size={40} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span data-as-written="" className="truncate text-[14.5px] font-semibold text-ink">{c.name}</span>
            <ModuleChip module={c.module} className="shrink-0" />
          </span>
          <span className="block truncate text-[12px] text-ink-3">
            {c.me?.status === "pending" ? "Request sent" : c.me?.role === "owner" ? "Owner" : c.me?.role === "moderator" ? "Moderator" : "Member"} · {c.members} member{c.members === 1 ? "" : "s"}
          </span>
        </span>
        {!!c.unread && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-semibold text-white">{c.unread} new</span>}
      </Link>
    </li>
  );
}
