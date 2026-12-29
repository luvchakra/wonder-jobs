"use client";
import { useLayoutEffect, useRef, type RefObject } from "react";
import { PictureInPicture2, Play } from "lucide-react";
import { thumbnailOf } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";
import { useWatch, type Place } from "./store";

// The player itself is the app's (WatchHost), so it plays on when this page is left. Its code is asked for with the page.
if (typeof window !== "undefined") void import("./Watch");

/**
 * Where a course's video goes on its page. The app's one player lies over it, waiting on this lesson or playing. While the
 * video is in the small window, or another course's is, the lesson's picture is here with the way to play it here.
 */
export function VideoPlace({ course, lesson, path, start, page, within, onPlay }: Pick<Place, "course" | "lesson" | "path" | "start" | "page"> & { within: RefObject<HTMLElement | null>; onPlay: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const wide = useWatch((s) => s.wide);
  const elsewhere = useWatch((s) => s.small);
  const own = useWatch((s) => s.now?.course.slug === course.slug);
  const grow = useWatch((s) => s.grow);
  const here = useRef(false);
  useLayoutEffect(() => {
    if (!el.current || !within.current) return;
    const place: Place = { el: el.current, within: within.current, course, lesson, path, start, page };
    const s = useWatch.getState();
    if (here.current) s.update(place);
    else s.arrive(place);
    here.current = true;
  }, [course, lesson, path, start, page, within]);
  useLayoutEffect(
    () => () => {
      here.current = false;
      useWatch.getState().leave();
    },
    [],
  );
  const picture = thumbnailOf(course.slug, lesson.id);
  return (
    <div ref={el} data-testid="video-place" className={cn("relative aspect-video w-full scroll-mt-40 overflow-hidden bg-ink lg:rounded-[16px]", wide && "lg:max-h-[calc(100dvh-7rem)]")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {picture && <img src={picture} alt="" className={cn("absolute inset-0 size-full object-cover", elsewhere && own && "opacity-40")} />}
      {elsewhere && (
        <button type="button" onClick={own ? grow : onPlay} className="group absolute inset-0 flex flex-col items-center justify-center gap-2 text-white outline-none">
          <span className="flex size-16 items-center justify-center rounded-full bg-brand-600 shadow-lg ring-4 ring-white/30 transition-transform group-hover:scale-105 group-focus-visible:ring-white motion-reduce:transition-none">
            {own ? <PictureInPicture2 className="size-7 -scale-100" aria-hidden /> : <Play className="size-7 translate-x-0.5" fill="currentColor" aria-hidden />}
          </span>
          <span className={cn("text-[15px] font-semibold", !own && picture && "sr-only")}>{own ? "Play it here" : `Play lesson ${lesson.id}`}</span>
        </button>
      )}
    </div>
  );
}
