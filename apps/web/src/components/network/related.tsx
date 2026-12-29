"use client";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { BookOpen, ChevronRight, MessageCircle, Plus, Search, UsersRound } from "lucide-react";
import type { Community } from "@/domain/network/communities";
import { communityTopics, isTopic, topicSearch, type Related } from "@/domain/network/topics";
import { interestLabel } from "@/domain/skills/courseCatalogue";
import type { Course } from "@/domain/skills/courses";
import { isLive, moduleById } from "@/modules/registry";
import { communityApi } from "@/services/network/client";
import { useFindText } from "@/wonderworks/find/text";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import { Button } from "@/components/common/Button";
import { useCourses } from "@/components/skillup/Courses";
import { CommunityAvatar } from "./community";

const PostSheet = dynamic(() => import("./PostSheet").then((m) => m.PostSheet), { ssr: false });

const href = (id: string) => `/app/network/communities/${id}`;
const people = (n: number) => `${n} member${n === 1 ? "" : "s"}`;
const LINE = "flex min-h-14 items-center gap-3 px-3.5 py-2.5 hover:bg-bg-soft";

/**
 * Talk about a course (owner, 2026-12-23: "interlink communities feature with find and courses"): the discussions about
 * it, the communities on its topic, and one button, which is whatever comes next for this member: start a discussion,
 * or, in no community yet, start one on the topic. Nothing shows when it can't be read.
 */
export function CourseCommunity({ course, attach }: { course: Course; /** The course's public page, which the discussion carries; none for a course only some may open. */ attach?: { page: string; title: string } }) {
  const [r, setR] = useState<Related | null>(null);
  const [writing, setWriting] = useState(false);
  const topics = course.interests.join(",");
  useEffect(() => {
    let live = true;
    communityApi.related({ topics: topics.split(","), course: course.slug }).then((x) => live && setR(x), () => undefined);
    return () => {
      live = false;
    };
  }, [course.slug, topics]);
  if (!r) return null;
  const topic = course.interests[0];
  const action = !r.onNetwork ? (
    <Button size="sm" variant="outline" href="/app/network/profile">
      Join the network
    </Button>
  ) : r.postIn && attach ? (
    <Button size="sm" variant="outline" onClick={() => setWriting(true)} icon={<Plus className="size-4" aria-hidden />}>
      Start a discussion
    </Button>
  ) : !r.communities.length && topic ? (
    <Button size="sm" variant="outline" href={`/app/network/communities?new=${topic}`} icon={<Plus className="size-4" aria-hidden />}>
      Start a community
    </Button>
  ) : null;
  const empty = !r.discussions.length && !r.communities.length;
  // Nothing to read, and nothing this member could start.
  if (empty && !action) return null;
  return (
    <section aria-labelledby="course-community" className="overflow-hidden rounded-[18px] border border-line bg-surface">
      <div className="flex min-h-14 items-center justify-between gap-3 px-3.5 py-2">
        <h2 id="course-community" className="text-[15px] font-semibold text-ink">
          Discuss this course
        </h2>
        {action}
      </div>
      {empty && <p className="border-t border-line px-3.5 py-3 text-[13px] text-ink-3">{r.onNetwork ? "No discussions about it yet." : "Meet others learning this in WonderWorks' communities."}</p>}
      <ul>
        {r.discussions.map((d) => (
          <li key={d.id} className="border-t border-line">
            <Link href={`${href(d.communityId)}/${d.id}`} className={LINE}>
              <MessageCircle className="size-5 shrink-0 text-brand-600" aria-hidden />
              <span className="min-w-0 flex-1">
                <span data-as-written="" className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{d.title}</span>
                <span className="block truncate text-[12px] text-ink-3">
                  {d.community} · {d.replies} {d.replies === 1 ? "reply" : "replies"} · {relativeTime(d.lastActivityAt)}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
            </Link>
          </li>
        ))}
        {r.communities.map((c) => (
          <li key={c.id} className="border-t border-line">
            <Link href={href(c.id)} className={LINE}>
              <CommunityAvatar c={c} size={32} />
              <span className="min-w-0 flex-1">
                <span data-as-written="" className="block truncate text-[14px] font-medium text-ink">{c.name}</span>
                <span className="block text-[12px] text-ink-3">
                  Community · {people(c.members)}
                  {c.joined ? " · Joined" : ""}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-ink-4" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {writing && attach && <PostSheet community={r.postIn} attach={{ ...attach, module: "skillup" }} onClose={() => setWriting(false)} />}
    </section>
  );
}

/**
 * On a Skill Up topic: the communities on it (or starting one) and its jobs in Find, in one line. The jobs link is always
 * there; the communities come once they're read.
 */
export function TopicLinks({ topic }: { topic: Course["interests"][number] }) {
  // Skill Up's page reads like Find: these are its pills.
  const text = useFindText();
  const chip = cn(CHIP, "shrink-0 font-normal", text.pill, text.pillTone);
  const [r, setR] = useState<{ topic: string; related: Related } | null>(null);
  useEffect(() => {
    let live = true;
    communityApi.related({ topics: [topic] }).then((related) => live && setR({ topic, related }), () => undefined);
    return () => {
      live = false;
    };
  }, [topic]);
  const now = r?.topic === topic ? r.related : null;
  return (
    <nav aria-label={`More on ${interestLabel(topic)}`} className="wj-scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0">
      <Link href={`/app/jobs?q=${encodeURIComponent(topicSearch(topic))}`} className={chip}>
        <Search className="size-3.5" aria-hidden /> {interestLabel(topic)} jobs
      </Link>
      {now?.communities.slice(0, 2).map((c) => (
        <Link key={c.id} href={href(c.id)} className={chip}>
          <UsersRound className="size-3.5" aria-hidden /> <span data-as-written="" className="max-w-[14rem] truncate">{c.name}</span>
        </Link>
      ))}
      {now && !now.communities.length && (
        <Link href={now.onNetwork ? `/app/network/communities?new=${topic}` : "/app/network/profile"} className={chip}>
          <UsersRound className="size-3.5" aria-hidden /> {now.onNetwork ? "Start a community" : "Join the network"}
        </Link>
      )}
    </nav>
  );
}

const CHIP = "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[12.5px] font-semibold text-ink-2 hover:border-brand-200 hover:text-brand-700";

/** From a community to what its topic has elsewhere: the courses on it (only when there are some) and its listings in Find. */
export function CommunityTopicLinks({ c }: { c: Pick<Community, "name" | "about" | "module"> }) {
  const topic = communityTopics({ name: c.name, about: c.about, module: c.module })[0];
  const m = c.module && !isTopic(c.module) ? moduleById(c.module) : undefined;
  if (!topic && !m) return null;
  return (
    <div className="flex flex-wrap gap-2 px-4 pb-3">
      {topic && <TopicCourses topic={topic} />}
      {m && isLive(m) && m.id !== "jobs" ? (
        <Link href={`/app/m/${m.id}`} className={CHIP}>
          <Search className="size-3.5" aria-hidden /> Find in {m.label}
        </Link>
      ) : (
        <Link href={topic ? `/app/jobs?q=${encodeURIComponent(topicSearch(topic))}` : "/app/jobs"} className={CHIP}>
          <Search className="size-3.5" aria-hidden /> {topic ? `${interestLabel(topic)} jobs` : "Find jobs"}
        </Link>
      )}
    </div>
  );
}

function TopicCourses({ topic }: { topic: Course["interests"][number] }) {
  const n = useCourses()?.filter((x) => x.interests.includes(topic)).length ?? 0;
  if (!n) return null;
  return (
    <Link href={`/app/skill-up?topic=${topic}`} className={CHIP}>
      <BookOpen className="size-3.5" aria-hidden /> {n} {n === 1 ? "course" : "courses"} on {interestLabel(topic)}
    </Link>
  );
}
