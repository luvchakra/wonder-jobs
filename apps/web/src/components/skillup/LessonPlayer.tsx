"use client";
import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";
import { Loader2, Play } from "lucide-react";
import { clock, thumbnailOf, type CourseLesson } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";
import type { PlayerPrefs } from "@/domain/skills/player";
import { silence, useLessonAudio } from "./player/useLessonAudio";
import { usePlayerPrefs } from "./player/usePlayerPrefs";
import { useLearnTime } from "./learnTime";
import type { Still } from "./watch/store";
import { VideoPlayer, type PlayerControl } from "./player/VideoPlayer";

interface Media {
  /** `<course>/<lesson>`. */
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
 * The course's video lessons, one at a time in the same player, so full screen and the small window last from lesson to
 * lesson. It waits ready to play, its controls showing, at the moment the learner left it (owner, 2026-12-29: "Show it in
 * a YouTube style with all the controls and everything in place, so that user can just click on the play button"): only
 * the picture there is loaded until Play. The link to a video lasts two hours; if it runs out (a long pause), a new one
 * is asked for once and the video carries on from the same place. It fills the box it's put in, which has its shape.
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
  place,
  onLeft,
  control,
  onShare,
  onNeedsAccount,
  small = false,
  onSmall,
  onStill,
  children,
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
  /** The second this lesson was left at. */
  place: number;
  /** The second it's at now, when the learner pauses or leaves. */
  onLeft: (at: number) => void;
  control?: Ref<PlayerControl>;
  /** Absent where the lesson can't be shared. */
  onShare?: () => void;
  /** Set for someone without an account: the video plays with its own controls, what needs one asks here, and no time is counted. */
  onNeedsAccount?: () => void;
  /** In the small window: only the picture, and what `children` puts over it. */
  small?: boolean;
  /** Shrinks it to the small window; absent where there's no app around it. */
  onSmall?: () => void;
  /** Whether it's moving, waiting for the learner, or at its end; and whether it couldn't be had. */
  onStill?: (still: Still, stuck: boolean) => void;
  children?: ReactNode;
}) {
  const key = `${course}/${lesson.id}`;
  const [media, setMedia] = useState<Media | null>(null);
  const picture = thumbnailOf(course, lesson.id);
  const [failure, setFailure] = useState<{ lesson: string; text: string } | null>(null);
  const [running, setRunning] = useState(false);
  const shell = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [chosen, setPrefs] = usePlayerPrefs();
  const visitor = !!onNeedsAccount;
  const prefs = visitor ? { ...chosen, audioOnly: false, autoplay: false } : chosen;
  // The sound on its own and the lessons after this one are for members.
  const change = (c: Partial<PlayerPrefs>) => (onNeedsAccount && (c.audioOnly || c.autoplay) ? onNeedsAccount() : setPrefs(c));
  useLearnTime(course, lesson.id, running && !visitor, prefs.audioOnly);
  const touch = useSyncExternalStore(watchTouch, () => matchMedia(TOUCH).matches, () => false);
  // A computer plays video in the background by itself; a phone needs the sound as a file of its own.
  const wantsSound = !visitor && (touch || prefs.audioOnly);
  const sound = useLessonAudio(course, lesson.id, next && !next.written && prefs.autoplay ? next.id : undefined, autoPlay && wantsSound);
  // Started once by the learner's own tap, the sound may start by itself from then on (iPhone).
  const allow = () => {
    const a = audio.current;
    if (!a || a.src || !wantsSound) return;
    a.src = silence();
    void a.play().catch(() => {});
  };
  const resumeAt = useRef(0);
  const renewed = useRef(false);
  const error = failure?.lesson === key ? failure.text : "";
  const ready = media?.lesson === key;
  const restAt = start?.lesson === lesson.id ? start.at : place;
  const player = useRef<PlayerControl>(null);
  useImperativeHandle(control, () => ({
    hold: () => player.current?.hold() ?? { at: 0, resume: () => {} },
    start: () => player.current?.start(),
    toggle: () => player.current?.toggle(),
    save: () => player.current?.save(),
  }));
  const [still, setStill] = useState<Still>("paused");
  const tellStill = useEffectEvent((to: Still, stuck: boolean) => onStill?.(to, stuck));
  // The next lesson being opened counts as playing.
  const moving = autoPlay && !error && !ready ? "playing" : still;
  useEffect(() => tellStill(moving, !!error), [moving, error]);

  // Fetches the link and hands back what to show; the callers set it.
  const ask = useCallback(async (): Promise<Media | string> => {
    try {
      const r = await fetch(`/api/skill-up/courses/video?course=${encodeURIComponent(course)}&lesson=${encodeURIComponent(lesson.id)}`);
      const d = (await r.json().catch(() => ({}))) as { url?: string; captions?: string | null; error?: string };
      if (!r.ok || !d.url) return d.error ?? "The video couldn't be opened. Try again.";
      return { lesson: `${course}/${lesson.id}`, url: d.url, captions: d.captions ? URL.createObjectURL(new Blob([d.captions], { type: "text/vtt" })) : null, words: d.captions ?? null };
    } catch {
      return "Check your connection and try again.";
    }
  }, [course, lesson.id]);
  // An answer for a lesson the learner has since left is dropped.
  const wanted = useRef(key);
  const show = useCallback(
    (m: Media | string) => {
      if (wanted.current !== key) return;
      if (typeof m === "string") return setFailure({ lesson: key, text: m });
      setFailure(null);
      setMedia(m);
    },
    [key],
  );

  const rested = useRef(!autoPlay);
  const begin = useEffectEvent(() => {
    resumeAt.current = restAt;
    return ready;
  });
  // The account's newer copy may say it was left elsewhere, while it waits.
  useEffect(() => {
    if (!autoPlay) resumeAt.current = restAt;
  }, [autoPlay, restAt]);
  useEffect(() => {
    wanted.current = key;
    renewed.current = false;
    const waited = rested.current;
    rested.current = !autoPlay;
    // Already here, waiting: Play needs nothing more.
    if (begin() && waited) return;
    let off = false;
    const open = () => {
      document.removeEventListener("visibilitychange", open);
      void ask().then((m) => {
        if (off) return;
        // On a locked phone the network may be asleep while the sound plays on: ask again once it's opened.
        if (autoPlay && typeof m === "string" && document.hidden) return document.addEventListener("visibilitychange", open);
        // Nobody has pressed Play yet: it's asked for again when they do, and says so then if it can't be had.
        if (autoPlay || typeof m !== "string") show(m);
      });
    };
    open();
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", open);
    };
  }, [autoPlay, ask, show, key]);
  useEffect(() => {
    const url = media?.captions;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [media]);

  const failed = (at: number) => {
    // The last lesson's link failing while the next one opens isn't this lesson's trouble.
    if (!ready) return;
    if (!autoPlay) return setMedia(null);
    if (renewed.current) return setFailure({ lesson: key, text: "The video stopped loading. Try again." });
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
    <div ref={shell} onClickCapture={allow} tabIndex={-1} data-shell className={cn("relative size-full overflow-hidden bg-ink outline-none [&:has([role=menu])>button]:invisible [&:fullscreen]:rounded-none [&:fullscreen]:ring-0", small ? "rounded-[14px] shadow-xl ring-1 ring-black/15" : "lg:rounded-[16px] lg:shadow-sm lg:ring-1 lg:ring-line-strong")}>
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
          id={key}
          title={`${lesson.id} ${lesson.title}`}
          small={small}
          onSmall={onSmall}
          onStill={setStill}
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
            onPlaying();
          }}
          onRunning={setRunning}
          onError={failed}
          onEnded={onEnded}
          startAt={() => resumeAt.current}
          resting={!autoPlay}
          restAt={restAt}
          onStart={onPlay}
          onLeft={onLeft}
          control={player}
          onShare={onShare}
        />
      )}
      {error && small ? (
        <p role="alert" className="absolute inset-0 flex items-end bg-ink p-2 text-[12px] leading-tight text-white">
          The video stopped. Open the course to try again.
        </p>
      ) : error ? (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink px-6 text-center text-white">
          <p className="text-[14px]">{error}</p>
          <button type="button" onClick={retry} className="min-h-[44px] rounded-full bg-white px-5 text-[14px] font-semibold text-ink">
            Try again
          </button>
        </div>
      ) : ready && autoPlay ? null : autoPlay ? (
        <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-ink text-[14px] text-white">
          <Loader2 className="size-5 animate-spin" aria-hidden /> <span className={cn(small && "sr-only")}>Opening the lesson…</span>
        </p>
      ) : (
        <button
          type="button"
          onClick={() => {
            player.current?.start();
            onPlay();
          }}
          className={cn("group absolute flex flex-col items-center justify-center gap-2 rounded-full text-white outline-none", ready ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : "inset-0")}
        >
          {/* Its own controls are here once the video is; until then, its thumbnail. */}
          {picture && !ready && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picture} alt="" className="absolute inset-0 size-full object-cover" />
              <span className="absolute inset-0 bg-black/10 transition-colors group-hover:bg-transparent" aria-hidden />
            </>
          )}
          <span className="relative flex size-16 items-center justify-center rounded-full bg-brand-600 shadow-lg ring-4 ring-white/30 transition-transform group-hover:scale-105 group-focus-visible:ring-white motion-reduce:transition-none">
            <Play className="size-7 translate-x-0.5" fill="currentColor" aria-hidden />
          </span>
          {/* The thumbnail already names the lesson. */}
          <span className={cn("relative text-[15px] font-semibold", (picture || ready) && "sr-only")}>
            Play lesson {lesson.id}
            {restAt > 0 && ` from ${clock(restAt)}`}
          </span>
        </button>
      )}
      {children}
    </div>
  );
}
