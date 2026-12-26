"use client";
import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { clock, lessonsOf, type Course } from "@/domain/skills/courses";
import { lessonAnchor, playerUrl, type CourseVideos } from "@/domain/skills/courseVideos";
import { sharedPicture } from "@/components/skillup/share";
import { cn } from "@/lib/cn";

/**
 * A course's lessons for a visitor: those on our YouTube channel play here, the rest are listed. Nothing is asked of
 * YouTube before Play is pressed (the Cookies page says so). `#lesson-1-2` opens the page at that lesson.
 */
export function PublicLessons({ course, videos }: { course: Course; videos?: CourseVideos }) {
  const lessons = lessonsOf(course);
  const playable = lessons.filter((l) => videos?.lessons[l.id]);
  const [at, setAt] = useState(playable[0]?.id);
  const [playing, setPlaying] = useState(false);
  const player = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const follow = () => {
      const l = lessonsOf(course).find((x) => videos?.lessons[x.id] && `#${lessonAnchor(x.id)}` === location.hash);
      if (!l) return;
      setAt(l.id);
      setPlaying(false);
      player.current?.scrollIntoView({ block: "center" });
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [course, videos]);

  const now = playable.find((l) => l.id === at);
  const video = now && videos!.lessons[now.id];
  const picture = now && (sharedPicture(course, now) ?? `https://i.ytimg.com/vi/${video!.id}/hqdefault.jpg`);
  const watch = (id: string) => {
    setAt(id);
    setPlaying(true);
    player.current?.scrollIntoView({ block: "center" });
    player.current?.focus({ preventScroll: true });
  };
  return (
    <>
      {now && video && (
        <div ref={player} tabIndex={-1} className="scroll-mt-24 outline-none">
          <div className="relative aspect-video overflow-hidden rounded-[16px] bg-[#17181f]">
            {playing ? (
              <iframe key={video.id} src={`${playerUrl(video.id)}?autoplay=1&rel=0&playsinline=1`} title={`${now.title}, from ${course.title}`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen className="absolute inset-0 size-full" />
            ) : (
              <button type="button" onClick={() => watch(now.id)} aria-label={`Play lesson ${now.id}: ${now.title}`} className="group absolute inset-0 grid size-full place-items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- our own static thumbnail */}
                <img src={picture} alt="" width={960} height={540} className="absolute inset-0 size-full object-cover" />
                <span className="relative grid size-16 place-items-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-white/30 transition-transform group-hover:scale-105" aria-hidden>
                  <Play className="size-7 translate-x-0.5" fill="currentColor" />
                </span>
              </button>
            )}
          </div>
          <p className="mt-2.5 text-[14px] text-ink-2" aria-live="polite">
            <span className="font-semibold text-ink">
              Lesson {now.id}: {now.title}
            </span>{" "}
            · Plays from YouTube
          </p>
        </div>
      )}
      <h2 className="mt-9 text-[20px] font-semibold tracking-tight text-ink">Lessons</h2>
      {course.modules.map((m, i) => m.lessons.length > 0 && (
        <section key={m.title} className="mt-5">
          <h3 className="text-[14px] font-semibold text-ink-2">
            {i + 1}. {m.title}
          </h3>
          <ol className="mt-1 divide-y divide-line">
            {m.lessons.map((l) => {
              const body = (
                <>
                  <span className="min-w-0">
                    <span className={cn("block text-[15px] font-medium text-ink", l.id === at && "text-brand-700")}>
                      {l.id} {l.title}
                    </span>
                    <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-3">{l.goal}</span>
                    <span className="mt-1 flex items-center gap-1 text-[12.5px] tabular-nums text-ink-3">
                      {videos?.lessons[l.id] && (
                        <span className="inline-flex items-center gap-1 font-semibold text-brand-600">
                          <Play className="size-3" fill="currentColor" aria-hidden /> Play ·
                        </span>
                      )}
                      {clock(l.seconds)} min
                    </span>
                  </span>
                </>
              );
              return (
                <li key={l.id} id={lessonAnchor(l.id)} className="scroll-mt-24" aria-current={l.id === at || undefined}>
                  {videos?.lessons[l.id] ? (
                    <button type="button" onClick={() => watch(l.id)} className="block w-full rounded-[8px] py-3 text-left hover:bg-surface-2">
                      {body}
                    </button>
                  ) : (
                    <div className="py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}
