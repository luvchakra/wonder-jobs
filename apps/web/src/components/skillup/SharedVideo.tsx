"use client";
import { useRef, useState } from "react";
import { ArrowRight, BookOpen, PlayCircle } from "lucide-react";
import { WonderLogo } from "@/components/brand/WonderLogo";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { LessonPlayer } from "@/components/skillup/LessonPlayer";
import { sharedHref } from "@/components/skillup/share";
import type { PlayerControl } from "@/components/skillup/player/VideoPlayer";
import { clock, type Course, type CourseLesson } from "@/domain/skills/courses";
import { playsForAnyone } from "@/domain/skills/sharing";
import { cn } from "@/lib/cn";

/** What stays open to someone without an account, as everywhere on the site. */
const OPEN = [
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/cookies", label: "Cookies" },
  { href: "/security", label: "Security" },
  { href: "/contact", label: "Contact" },
];
const go = (href: string) => () => window.location.assign(href);

/**
 * A video someone shared, for a visitor without an account (owner, 2026-12-29: "the user should not be required to log
 * in … if the user tries to take any action, like tries to click on any other icon, video or anything, then it should ask
 * to log in first or sign up first"). The video is first on the page and starts by itself; its own controls work, and
 * every other press asks, then goes on to what was pressed, or back to this video at the same second.
 */
export function SharedVideo({ course, lesson, start, mark }: { course: Course; lesson: CourseLesson; /** The second it starts at, when the sender chose one. */ start: number; mark: string }) {
  const player = useRef<PlayerControl>(null);
  const [wide, setWide] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [ask, setAsk] = useState<{ next: string; reason: string; resume: () => void } | null>(null);
  const hrefOf = (l: CourseLesson, at = 0) => sharedHref(course, l, at, l.id === lesson.id ? mark : undefined, playsForAnyone(course, l));
  /** The video waits while they decide, and goes on if they'd rather keep watching. */
  const need = (reason: string, next?: string) => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    const { at, resume } = player.current?.hold() ?? { at: 0, resume: () => {} };
    setAsk({ reason, next: next ?? hrefOf(lesson, Math.floor(at)), resume });
  };
  const more = () => need("watch the other lessons");
  const width = cn("mx-auto w-full", wide ? "max-w-6xl" : "max-w-4xl");
  return (
    <div className="flex min-h-dvh flex-col bg-bg text-ink">
      <header className={cn(width, "flex items-center justify-between gap-3 px-4 py-2 md:px-6")}>
        <button type="button" aria-label="WonderWorks home" onClick={() => need("go on")} className="flex min-h-11 min-w-0 items-center">
          <WonderLogo href={null} size={24} />
        </button>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={go(`/sign-in?next=${encodeURIComponent(hrefOf(lesson, start))}`)}>
            Sign in
          </Button>
          <Button variant="outline" size="sm" className="max-[360px]:hidden" onClick={go(`/sign-up?next=${encodeURIComponent(hrefOf(lesson, start))}`)}>
            Create account
          </Button>
        </div>
      </header>
      <main id="main" className={cn(width, "flex-1 pb-8 md:px-6")}>
        <section id="lesson" aria-label={`Lesson ${lesson.id}`} className={cn("aspect-video w-full", wide && "lg:max-h-[calc(100dvh-7rem)]")}>
          <LessonPlayer
            course={course.slug}
            lesson={lesson}
            autoPlay={playing}
            replay={0}
            wide={wide}
            onWide={() => setWide((w) => !w)}
            onPlay={() => setPlaying(true)}
            onPrevious={course.modules[0]?.lessons[0]?.id === lesson.id ? undefined : more}
            onNext={course.modules.findLast((m) => m.lessons.length)?.lessons.at(-1)?.id === lesson.id ? undefined : more}
            onPlaying={() => {}}
            onEnded={() => {}}
            start={start ? { lesson: lesson.id, at: start } : undefined}
            place={0}
            onLeft={() => {}}
            control={player}
            onShare={() => need("share this video")}
            onNeedsAccount={() => need("use this")}
          />
        </section>
        <div className="px-4 md:px-0">
          <h1 className="mt-4 text-[20px] font-semibold leading-tight text-ink">{lesson.title}</h1>
          <p className="mt-1 text-[13px] text-ink-3">
            Lesson {lesson.id} of {course.title} · {clock(lesson.seconds)} min
          </p>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{lesson.goal}</p>
          <Button className="mt-4" iconRight={<ArrowRight className="size-4" aria-hidden />} onClick={() => need("open the course", sharedHref(course))}>
            See the course
          </Button>
          <h2 className="mt-7 text-[16px] font-semibold text-ink">More in {course.title}</h2>
          {course.modules.map((m, i) => m.lessons.length > 0 && (
            <section key={m.title} className="mt-4">
              <h3 className="text-[13px] font-semibold text-ink-2">
                {i + 1}. {m.title}
              </h3>
              <ol className="mt-1 divide-y divide-line">
                {m.lessons.map((l) => {
                  const here = l.id === lesson.id;
                  const Icon = l.written ? BookOpen : PlayCircle;
                  const row = cn("flex min-h-11 w-full items-center gap-3 py-2 text-left text-[14px]", here ? "font-semibold text-brand-700" : "text-ink");
                  const inside = (
                    <>
                      <Icon className={cn("size-[18px] shrink-0", here ? "text-brand-600" : "text-ink-3")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        {l.id} {l.title}
                      </span>
                      <span className="shrink-0 text-[12px] tabular-nums text-ink-3">{clock(l.seconds)}</span>
                    </>
                  );
                  return (
                    <li key={l.id} aria-current={here || undefined}>
                      {here ? (
                        <p className={row}>{inside}</p>
                      ) : (
                        <button type="button" className={cn(row, "hover:bg-bg-soft")} onClick={() => need(l.written ? "read this lesson" : "watch this lesson", hrefOf(l))}>
                          {inside}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </main>
      <footer className={cn(width, "px-4 pb-6 md:px-6")}>
        <ul aria-label="Legal" className="flex flex-wrap gap-x-5 border-t border-line pt-2 text-[12px] text-ink-3">
          {OPEN.map((l) => (
            <li key={l.href}>
              {/* A tab of its own, so the video isn't lost. */}
              <a href={l.href} target="_blank" className="inline-flex min-h-11 items-center hover:text-ink">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </footer>
      <Modal
        open={ask !== null}
        onClose={() => {
          setAsk(null);
          ask?.resume();
        }}
        title="Create an account to continue"
        description={`It's free, and takes a minute. You need an account to ${ask?.reason ?? "continue"}.`}
        size="sm"
        footer={
          <div className="flex w-full flex-col gap-2">
            <Button full onClick={go(`/sign-up?next=${encodeURIComponent(ask?.next ?? "")}`)}>
              Create account
            </Button>
            <Button full variant="outline" onClick={go(`/sign-in?next=${encodeURIComponent(ask?.next ?? "")}`)}>
              I already have an account — sign in
            </Button>
          </div>
        }
      >
        <p className="text-[13px] text-ink-3">Close this to go on with the video.</p>
      </Modal>
    </div>
  );
}
