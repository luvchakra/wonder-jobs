"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SkipBack, SkipForward } from "lucide-react";
import type { Course } from "@/domain/skills/courses";
import { nextOnPath } from "@/domain/skills/learningPath";
import { Button } from "@/components/common/Button";
import { playHref, usePath, usePaused, useWatched } from "@/components/skillup/Courses";
import { cn } from "@/lib/cn";

/** Seconds between a course's end and the path's next one: time to stay for its quizzes. */
const WAIT = 10;

/** Under the player while the learning path is playing: where this course is on it, the courses either side, and what follows when it ends. */
export function PathStrip({ course, courses, ended, hold }: { course: Course; courses: Course[]; /** The learner is busy (sharing): the next course doesn't start by itself. */ hold: boolean; /** The course's last lesson has just finished. */ ended: boolean }) {
  const slugs = usePath();
  const watched = useWatched();
  const paused = usePaused();
  const path = useMemo(() => slugs.map((s) => courses.find((c) => c.slug === s)).filter((c) => c !== undefined), [slugs, courses]);
  const at = path.findIndex((c) => c.slug === course.slug);
  if (at < 0) return null;
  const next = nextOnPath(path, { watched, paused }, course.slug);
  const back = path[at - 1];
  const round = "grid size-11 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-bg-soft";
  return (
    <div className="mt-3 rounded-[14px] border border-line bg-surface px-3 py-1.5">
      <div className="flex min-h-11 items-center gap-1">
        <p className="min-w-0 flex-1 text-[13px]">
          <span className="block font-semibold text-ink">
            My learning path · {at + 1} of {path.length}
          </span>
          <span className="block truncate text-ink-3">{next ? `Next: ${next.title}` : "Nothing left after this"}</span>
        </p>
        {back && (
          <Link href={playHref(back, true)} aria-label={`Previous course: ${back.title}`} className={round}>
            <SkipBack className="size-5" aria-hidden />
          </Link>
        )}
        {next && (
          <Link href={playHref(next, true)} aria-label={`Next course: ${next.title}`} className={cn(round, "text-brand-700")}>
            <SkipForward className="size-5" aria-hidden />
          </Link>
        )}
      </div>
      {ended && next && <UpNext course={next} hold={hold} />}
    </div>
  );
}

function UpNext({ course, hold }: { course: Course; hold: boolean }) {
  const router = useRouter();
  const [left, setLeft] = useState(WAIT);
  const [staying, setStaying] = useState(false);
  // Once held, it stays: the learner starts the next course when they want it.
  if (hold && !staying) setStaying(true);
  const href = playHref(course, true);
  useEffect(() => {
    if (staying) return;
    if (left <= 0) return router.push(href);
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left, staying, router, href]);
  if (staying) return null;
  return (
    <div className="flex items-center gap-2 border-t border-line py-2">
      <p className="min-w-0 flex-1 text-[13px] text-ink-2">
        <span role="status">{course.title} is next</span> <span aria-hidden>in {left}s</span>
      </p>
      <Button size="sm" variant="ghost" onClick={() => setStaying(true)}>
        Stay here
      </Button>
      <Button size="sm" href={href}>
        Play now
      </Button>
    </div>
  );
}
