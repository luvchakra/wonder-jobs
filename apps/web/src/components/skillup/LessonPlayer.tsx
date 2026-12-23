"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { thumbnailOf, type CourseLesson } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";

interface Media {
  url: string;
  /** The captions as a local file, made from the text the server read; null when there are none. */
  captions: string | null;
}

/**
 * One lesson's video. The link to it is asked for only when the learner presses Play, and lasts two hours; if it runs out
 * part-way (a long pause), a new one is asked for once and the video carries on from the same place.
 */
export function LessonPlayer({ course, lesson, autoPlay, onPlay, onEnded }: { course: string; lesson: CourseLesson; autoPlay: boolean; onPlay: () => void; onEnded: () => void }) {
  const [media, setMedia] = useState<Media | null>(null);
  const picture = thumbnailOf(course, lesson.id);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const resumeAt = useRef(0);
  const renewed = useRef(false);

  // Fetches the link and hands back what to show; the callers set it.
  const ask = useCallback(async (): Promise<Media | string> => {
    try {
      const r = await fetch(`/api/skill-up/courses/video?course=${encodeURIComponent(course)}&lesson=${encodeURIComponent(lesson.id)}`);
      const d = (await r.json().catch(() => ({}))) as { url?: string; captions?: string | null; error?: string };
      if (!r.ok || !d.url) return d.error ?? "The video couldn't be opened. Try again.";
      return { url: d.url, captions: d.captions ? URL.createObjectURL(new Blob([d.captions], { type: "text/vtt" })) : null };
    } catch {
      return "Check your connection and try again.";
    }
  }, [course, lesson.id]);
  const show = (m: Media | string) => (typeof m === "string" ? setError(m) : setMedia(m));

  useEffect(() => {
    if (!autoPlay) return;
    let off = false;
    void ask().then((m) => !off && show(m));
    return () => {
      off = true;
    };
  }, [autoPlay, ask]);
  useEffect(() => {
    const url = media?.captions;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [media]);

  const failed = () => {
    if (renewed.current) return setError("The video stopped loading. Try again.");
    renewed.current = true;
    resumeAt.current = video.current?.currentTime ?? 0;
    void ask().then(show);
  };
  const retry = () => {
    renewed.current = false;
    setError("");
    setMedia(null);
    void ask().then(show);
  };

  return (
    <div className={cn("relative aspect-video overflow-hidden rounded-[16px]", !(media && !error) && "bg-ink")}>
      {error ? (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-white">
          <p className="text-[14px]">{error}</p>
          <button type="button" onClick={retry} className="min-h-[44px] rounded-full bg-white px-5 text-[14px] font-semibold text-ink">
            Try again
          </button>
        </div>
      ) : media ? (
        <video
          ref={video}
          src={media.url}
          controls
          autoPlay
          playsInline
          controlsList="nodownload"
          aria-label={`${lesson.id} ${lesson.title}`}
          className="absolute inset-0 size-full"
          onLoadedMetadata={(e) => {
            if (resumeAt.current) e.currentTarget.currentTime = resumeAt.current;
            resumeAt.current = 0;
          }}
          onPlaying={() => {
            renewed.current = false;
          }}
          onError={failed}
          onEnded={onEnded}
        >
          {media.captions && <track kind="captions" src={media.captions} srcLang="en" label="English" default />}
        </video>
      ) : autoPlay ? (
        <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-[14px] text-white">
          <Loader2 className="size-5 animate-spin" aria-hidden /> Opening the lesson…
        </p>
      ) : (
        <button type="button" onClick={onPlay} className="group absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
          {picture && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />
              <span className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-transparent" aria-hidden />
            </>
          )}
          <span className="relative flex size-16 items-center justify-center rounded-full bg-brand-600 shadow-lg ring-4 ring-white/30 transition-transform group-hover:scale-105">
            <Play className="size-7 translate-x-0.5" fill="currentColor" aria-hidden />
          </span>
          {/* The thumbnail already names the lesson. */}
          <span className={cn("relative text-[15px] font-semibold", picture && "sr-only")}>Play lesson {lesson.id}</span>
        </button>
      )}
    </div>
  );
}
