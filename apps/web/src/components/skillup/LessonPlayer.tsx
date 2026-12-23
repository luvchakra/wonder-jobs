"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { Loader2, Play } from "lucide-react";
import { thumbnailOf, type CourseLesson } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";
import { silence, useLessonAudio } from "./player/useLessonAudio";
import { usePlayerPrefs } from "./player/usePlayerPrefs";
import { useLearnTime } from "./learnTime";
import { VideoPlayer, type PlayerControl } from "./player/VideoPlayer";

interface Media {
  lesson: string;
  url: string;
  /** The captions as a local file, made from the text the server read; null when there are none. */
  captions: string | null;
  /** The same captions as text. */
  words: string | null;
}

const TOUCH = "(pointer: coarse)";
const watchTouch = (f: () => void) => {
  const m = matchMedia(TOUCH);
  m.addEventListener("change", f);
  return () => m.removeEventListener("change", f);
};

/**
 * The course's video lessons, one at a time in the same player, so full screen and the mini player last from lesson to
 * lesson. The link to a video is asked for only when the learner presses Play, and lasts two hours; if it runs out
 * part-way (a long pause), a new one is asked for once and the video carries on from the same place.
 */
export function LessonPlayer({
  course,
  lesson,
  autoPlay,
  replay,
  wide,
  onWide,
  onPlay,
  onPrevious,
  onNext,
  next,
  onPlaying,
  onEnded,
  start,
  control,
  onShare,
}: {
  course: string;
  lesson: CourseLesson;
  autoPlay: boolean;
  /** Goes up each time the learner opens the lesson that is already playing. */
  replay: number;
  wide: boolean;
  onWide: () => void;
  onPlay: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  /** The lesson after this one, whose sound is fetched ahead. */
  next?: CourseLesson;
  /** The video is running, also after Watch again. */
  onPlaying: () => void;
  /** Watched to the end; `advance` when the next lesson should start. */
  onEnded: (advance: boolean) => void;
  /** Where a shared link starts its lesson, the first time it plays. */
  start?: { lesson: string; at: number };
  control?: Ref<PlayerControl>;
  /** Absent where the lesson can't be shared. */
  onShare?: () => void;
}) {
  const [media, setMedia] = useState<Media | null>(null);
  const picture = thumbnailOf(course, lesson.id);
  const [failure, setFailure] = useState<{ lesson: string; text: string } | null>(null);
  const [running, setRunning] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [prefs, change] = usePlayerPrefs();
  useLearnTime(course, lesson.id, running, prefs.audioOnly);
  const touch = useSyncExternalStore(watchTouch, () => matchMedia(TOUCH).matches, () => false);
  // A computer plays video in the background by itself; a phone needs the sound as a file of its own.
  const wantsSound = touch || prefs.audioOnly;
  const sound = useLessonAudio(course, lesson.id, next && !next.written && prefs.autoplay ? next.id : undefined, autoPlay && wantsSound);
  // Started once by the learner's own tap, the sound may start by itself from then on (iPhone).
  const allow = () => {
    const a = audio.current;
    if (!a || a.src || !wantsSound) return;
    a.src = silence();
    void a.play().catch(() => {});
  };
  const resumeAt = useRef(0);
  const first = useRef(start);
  const renewed = useRef(false);
  const error = failure?.lesson === lesson.id ? failure.text : "";
  const ready = media?.lesson === lesson.id;

  // Fetches the link and hands back what to show; the callers set it.
  const ask = useCallback(async (): Promise<Media | string> => {
    try {
      const r = await fetch(`/api/skill-up/courses/video?course=${encodeURIComponent(course)}&lesson=${encodeURIComponent(lesson.id)}`);
      const d = (await r.json().catch(() => ({}))) as { url?: string; captions?: string | null; error?: string };
      if (!r.ok || !d.url) return d.error ?? "The video couldn't be opened. Try again.";
      return { lesson: lesson.id, url: d.url, captions: d.captions ? URL.createObjectURL(new Blob([d.captions], { type: "text/vtt" })) : null, words: d.captions ?? null };
    } catch {
      return "Check your connection and try again.";
    }
  }, [course, lesson.id]);
  // An answer for a lesson the learner has since left is dropped.
  const wanted = useRef(lesson.id);
  const show = useCallback(
    (m: Media | string) => {
      if (wanted.current !== lesson.id) return;
      if (typeof m === "string") return setFailure({ lesson: lesson.id, text: m });
      setFailure(null);
      setMedia(m);
    },
    [lesson.id],
  );

  useEffect(() => {
    wanted.current = lesson.id;
    renewed.current = false;
    resumeAt.current = first.current?.lesson === lesson.id ? first.current.at : 0;
    if (!autoPlay) return;
    let off = false;
    const open = () => {
      document.removeEventListener("visibilitychange", open);
      void ask().then((m) => {
        if (off) return;
        // On a locked phone the network may be asleep while the sound plays on: ask again once it's opened.
        if (typeof m === "string" && document.hidden) return document.addEventListener("visibilitychange", open);
        show(m);
      });
    };
    open();
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", open);
    };
  }, [autoPlay, ask, show, lesson.id]);
  useEffect(() => {
    const url = media?.captions;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [media]);

  const failed = (at: number) => {
    // The last lesson's link failing while the next one opens isn't this lesson's trouble.
    if (!ready) return;
    if (renewed.current) return setFailure({ lesson: lesson.id, text: "The video stopped loading. Try again." });
    renewed.current = true;
    resumeAt.current = at;
    void ask().then(show);
  };
  const retry = () => {
    renewed.current = false;
    setFailure(null);
    setMedia(null);
    void ask().then(show);
  };

  return (
    <div ref={shell} onClickCapture={allow} className={cn("relative aspect-video w-full overflow-hidden rounded-[16px] bg-ink [&:fullscreen]:rounded-none", wide && "lg:max-h-[calc(100dvh-7rem)]")}>
      <audio ref={audio} preload="auto" className="hidden" />
      {media && (
        <VideoPlayer
          shell={shell}
          audio={audio}
          sound={sound}
          prefs={prefs}
          onPrefs={change}
          words={media.words}
          src={media.url}
          captions={media.captions}
          title={`${lesson.id} ${lesson.title}`}
          picture={picture}
          busy={!ready || !!error}
          replay={replay}
          wide={wide}
          onWide={onWide}
          onPrevious={onPrevious}
          onNext={onNext}
          onLoaded={(v) => {
            if (resumeAt.current) v.currentTime = resumeAt.current;
          }}
          onPlaying={() => {
            renewed.current = false;
            resumeAt.current = 0;
            first.current = undefined;
            onPlaying();
          }}
          onRunning={setRunning}
          onError={failed}
          onEnded={onEnded}
          startAt={() => resumeAt.current}
          control={control}
          onShare={onShare}
        />
      )}
      {error ? (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink px-6 text-center text-white">
          <p className="text-[14px]">{error}</p>
          <button type="button" onClick={retry} className="min-h-[44px] rounded-full bg-white px-5 text-[14px] font-semibold text-ink">
            Try again
          </button>
        </div>
      ) : ready && autoPlay ? null : autoPlay ? (
        <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-ink text-[14px] text-white">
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
