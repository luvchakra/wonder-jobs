"use client";
import { useCallback, useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { Captions, CaptionsOff, Cast, ChevronsLeft, ChevronsRight, Loader2, LockOpen, Maximize, Minimize, Pause, PictureInPicture2, Play, RectangleHorizontal, RotateCcw, Settings, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { clock } from "@/domain/skills/courses";
import { keyAction, speedLabel, stepSpeed, type PlayerAction } from "@/domain/skills/player";
import { cn } from "@/lib/cn";
import { SeekBar } from "./SeekBar";
import { SettingsMenu, Switch, type Sleep } from "./SettingsMenu";
import { usePlayerPrefs } from "./usePlayerPrefs";

/** What Safari on iPhone and iPad offers in place of the standard calls. */
type AppleVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void; webkitShowPlaybackTargetPicker?: () => void };
/** Phones turn sideways for full screen where the browser lets a page ask. */
type Turnable = ScreenOrientation & { lock?: (to: "landscape") => Promise<void> };

const HIDE_AFTER = 3000;
const DOUBLE_TAP = 300;
const HOLD = 500;
const FAST = 2;
const CAPTION_TEXT = { small: "text-[clamp(11px,2.2cqw,20px)]", medium: "text-[clamp(13px,3cqw,28px)]", large: "text-[clamp(16px,4cqw,38px)]" } as const;

interface Flash {
  text: string;
  icon?: ReactNode;
  side?: "left" | "right";
}

function Press({ label, keys, onClick, big, className, pressed, children }: { label: string; keys?: string; onClick: () => void; big?: boolean; className?: string; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={keys ? `${label} (${keys})` : label}
      onClick={onClick}
      className={cn("flex shrink-0 items-center justify-center rounded-full text-white outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white disabled:opacity-40", big ? "size-14 bg-black/50 [&_svg]:size-7" : "size-11 [&_svg]:size-[22px]", className)}
    >
      {children}
    </button>
  );
}

/**
 * The lesson's video with YouTube's controls (owner, 2026-12-23). On a wide screen with a mouse they sit in one bar under
 * the seek bar; on a phone or tablet, play is in the middle and the rest in the corners, with YouTube's touch gestures.
 */
export function VideoPlayer({
  shell,
  src,
  captions,
  title,
  picture,
  busy,
  replay,
  wide,
  onWide,
  onPrevious,
  onNext,
  onLoaded,
  onPlaying,
  onError,
  onEnded,
}: {
  /** The box that goes full screen; it outlives each lesson, so the next one stays full screen. */
  shell: RefObject<HTMLDivElement | null>;
  src: string;
  captions: string | null;
  title: string;
  picture: string | null;
  /** The next lesson is being opened: keys and gestures wait. */
  busy: boolean;
  /** Goes up each time the learner opens the lesson that is already here. */
  replay: number;
  wide: boolean;
  onWide: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onLoaded: (v: HTMLVideoElement) => void;
  onPlaying: () => void;
  /** The video stopped loading, this many seconds in. */
  onError: (at: number) => void;
  onEnded: (advance: boolean) => void;
}) {
  const [prefs, change] = usePlayerPrefs();
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [paused, setPaused] = useState(true);
  const [over, setOver] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [awake, setAwake] = useState(true);
  const [menu, setMenu] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [left, setLeft] = useState(false);
  const [loop, setLoop] = useState(false);
  const [sleep, setSleep] = useState<Sleep>(null);
  const [locked, setLocked] = useState(false);
  const [fill, setFill] = useState(false);
  const [full, setFull] = useState(false);
  const [compact, setCompact] = useState(false);
  const [touch, setTouch] = useState(false);
  const [fast, setFast] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [cue, setCue] = useState("");
  const [castable, setCastable] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<HTMLTrackElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gesture = useRef<{ fingers: Map<number, { x: number; y: number }>; x: number; y: number; spread: number; held: boolean; moved: boolean; hold?: ReturnType<typeof setTimeout>; tap?: ReturnType<typeof setTimeout>; lastTap: number; lastSide: string; skipped: number }>({ fingers: new Map(), x: 0, y: 0, spread: 0, held: false, moved: false, lastTap: 0, lastSide: "", skipped: 0 });

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setAwake(false), HIDE_AFTER);
  }, []);
  const say = (f: Flash) => {
    setFlash(f);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 700);
  };
  // On touch a tap may hide the controls while paused; with a mouse they stay until it plays.
  const visible = !locked && (awake || menu || scrubbing || (paused && !touch));

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
    wake();
  };
  const seekTo = (t: number) => {
    const v = video.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(0, t), v.duration);
    setTime(v.currentTime);
    setOver(false);
  };
  const seekBy = (by: number, total = Math.abs(by)) => {
    const v = video.current;
    if (!v) return;
    seekTo(v.currentTime + by);
    say({ text: `${total} seconds`, icon: by < 0 ? <ChevronsLeft /> : <ChevronsRight />, side: by < 0 ? "left" : "right" });
  };
  const setVolume = (volume: number) => change({ volume, muted: volume === 0 });
  const setSpeed = (speed: number) => {
    change({ speed });
    say({ text: speedLabel(speed) });
  };
  const fullScreen = async () => {
    const v = video.current as AppleVideo | null;
    if (document.fullscreenElement) return document.exitFullscreen().catch(() => {});
    if (!document.fullscreenEnabled || !shell.current) return v?.webkitEnterFullscreen?.();
    try {
      await shell.current.requestFullscreen({ navigationUI: "hide" });
      if (touch) await (screen.orientation as Turnable | undefined)?.lock?.("landscape");
    } catch {
      // Refused, or this device doesn't turn: the video plays on as it is.
    }
  };
  const miniPlayer = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else {
        await video.current?.requestPictureInPicture();
        // The mini player floats over the page, so an empty full screen mustn't stay behind it.
        if (document.fullscreenElement) await document.exitFullscreen();
      }
    } catch {
      // The browser refused; nothing changes.
    }
  };
  const cast = () => {
    const v = video.current as AppleVideo | null;
    if (v?.webkitShowPlaybackTargetPicker) v.webkitShowPlaybackTargetPicker();
    else void v?.remote?.prompt().catch(() => {});
  };
  const canMini = typeof document !== "undefined" && document.pictureInPictureEnabled;

  const act = (a: PlayerAction) => {
    const v = video.current;
    if (!v) return;
    wake();
    switch (a.do) {
      case "toggle":
        say({ text: "", icon: v.paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" /> });
        return toggle();
      case "mute":
        say({ text: "", icon: prefs.muted ? <Volume2 /> : <VolumeX /> });
        return change({ muted: !prefs.muted, volume: prefs.volume || 0.5 });
      case "captions":
        return captions ? change({ captions: !prefs.captions }) : undefined;
      case "full":
        return void fullScreen();
      case "wide":
        return full ? undefined : onWide();
      case "mini":
        return canMini ? void miniPlayer() : undefined;
      case "next":
        return onNext?.();
      case "previous":
        return onPrevious?.();
      case "seek":
        return seekBy(a.by);
      case "jump":
        return seekTo(a.to * v.duration);
      case "frame":
        return v.paused ? seekTo(v.currentTime + a.by / 30) : undefined;
      case "speed":
        return setSpeed(stepSpeed(prefs.speed, a.dir));
      case "volume": {
        const next = Math.round(Math.min(1, Math.max(0, (prefs.muted ? 0 : prefs.volume) + a.by)) * 100) / 100;
        setVolume(next);
        return say({ text: `${Math.round(next * 100)}%`, icon: next ? <Volume2 /> : <VolumeX /> });
      }
    }
  };

  // ---- keys ----
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (busy || locked || e.defaultPrevented || el.closest?.("input, textarea, select, [contenteditable=true], [role=menu], [role=dialog]")) return;
    const inside = !!shell.current?.contains(el);
    const presses = !!el.closest?.("button, a, summary, [role=button]");
    const focus = el === document.body ? "page" : !inside ? "other" : "player";
    if (presses && (e.key === " " || e.key === "Enter")) return;
    const a = keyAction(e, focus);
    if (!a) return;
    e.preventDefault();
    act(a);
  });
  useEffect(() => {
    const f = (e: KeyboardEvent) => onKey(e);
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, []);

  // ---- keep the video in step with the choices ----
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.volume = prefs.volume;
    v.muted = prefs.muted;
    v.defaultPlaybackRate = prefs.speed;
    v.playbackRate = fast ? FAST : prefs.speed;
  }, [src, prefs.volume, prefs.muted, prefs.speed, fast]);
  useEffect(() => {
    if (busy) video.current?.pause();
  }, [busy]);
  useEffect(() => {
    if (!replay) return;
    void video.current?.play().catch(() => {});
  }, [replay]);

  // Captions are drawn here, so they rise above the controls; the iPhone's own full screen draws them itself.
  useEffect(() => {
    const t = track.current?.track;
    if (!t) return;
    t.mode = "hidden";
    const read = () => setCue([...(t.activeCues ?? [])].map((c) => (c as VTTCue).getCueAsHTML().textContent ?? "").join("\n"));
    t.addEventListener("cuechange", read);
    return () => {
      t.removeEventListener("cuechange", read);
      setCue("");
    };
  }, [captions]);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const enter = () => {
      if (track.current && prefs.captions) track.current.track.mode = "showing";
    };
    const exit = () => {
      if (track.current) track.current.track.mode = "hidden";
    };
    v.addEventListener("webkitbeginfullscreen", enter);
    v.addEventListener("webkitendfullscreen", exit);
    return () => {
      v.removeEventListener("webkitbeginfullscreen", enter);
      v.removeEventListener("webkitendfullscreen", exit);
    };
  }, [prefs.captions]);

  // ---- the screen around it ----
  useEffect(() => {
    const box = shell.current;
    if (!box) return;
    const coarse = matchMedia("(pointer: coarse)");
    const measure = () => {
      setTouch(coarse.matches);
      setCompact(coarse.matches || box.clientWidth < 600);
    };
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    const changed = () => {
      const on = document.fullscreenElement === box;
      setFull(on);
      if (!on) {
        setFill(false);
        setLocked(false);
      }
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      watch.disconnect();
      document.removeEventListener("fullscreenchange", changed);
    };
  }, [shell]);
  useEffect(() => {
    const v = video.current as AppleVideo | null;
    if (!v) return;
    if (v.webkitShowPlaybackTargetPicker) {
      const seen = (e: Event) => setCastable((e as Event & { availability?: string }).availability === "available");
      v.addEventListener("webkitplaybacktargetavailabilitychanged", seen);
      return () => v.removeEventListener("webkitplaybacktargetavailabilitychanged", seen);
    }
    v.remote?.watchAvailability((yes) => setCastable(yes)).catch(() => {});
    return () => void v.remote?.cancelWatchAvailability().catch(() => {});
  }, [src]);
  useEffect(() => {
    if (typeof sleep !== "number") return;
    const t = setTimeout(() => {
      video.current?.pause();
      setSleep(null);
    }, sleep * 60_000);
    return () => clearTimeout(t);
  }, [sleep]);
  useEffect(() => {
    const g = gesture.current;
    return () => {
      for (const t of [hideTimer.current, flashTimer.current, g.hold, g.tap]) clearTimeout(t);
    };
  }, []);

  // The phone's lock screen, notification and headset buttons.
  const media = useEffectEvent((a: PlayerAction) => act(a));
  const hasNext = !!onNext;
  const hasPrevious = !!onPrevious;
  useEffect(() => {
    const s = navigator.mediaSession;
    if (!s || typeof MediaMetadata === "undefined") return;
    s.metadata = new MediaMetadata({ title, artist: "WonderWorks Skill Up", artwork: picture ? [{ src: picture, sizes: "640x360", type: "image/webp" }] : [] });
    const set = (name: MediaSessionAction, f: (() => void) | null) => {
      try {
        s.setActionHandler(name, f);
      } catch {
        // This browser doesn't know that button.
      }
    };
    set("seekbackward", () => media({ do: "seek", by: -10 }));
    set("seekforward", () => media({ do: "seek", by: 10 }));
    set("previoustrack", hasPrevious ? () => media({ do: "previous" }) : null);
    set("nexttrack", hasNext ? () => media({ do: "next" }) : null);
    return () => {
      s.metadata = null;
      for (const n of ["seekbackward", "seekforward", "previoustrack", "nexttrack"] as const) set(n, null);
    };
  }, [title, picture, hasNext, hasPrevious]);

  // ---- mouse and touch on the picture itself ----
  const spreadOf = (f: Map<number, { x: number; y: number }>) => {
    const [a, b] = [...f.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const g = gesture.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    g.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    clearTimeout(g.hold);
    if (g.fingers.size > 1) {
      g.spread = spreadOf(g.fingers);
      g.moved = true;
      return;
    }
    Object.assign(g, { x: e.clientX, y: e.clientY, spread: 0, moved: false, held: false });
    g.hold = setTimeout(() => {
      if (video.current?.paused) return;
      g.held = true;
      setFast(true);
    }, HOLD);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") wake();
    const g = gesture.current;
    if (!g.fingers.has(e.pointerId)) return;
    g.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!g.held && Math.hypot(e.clientX - g.x, e.clientY - g.y) > 12) {
      g.moved = true;
      clearTimeout(g.hold);
    }
  };
  const release = () => {
    const g = gesture.current;
    clearTimeout(g.hold);
    if (g.held) setFast(false);
  };
  const tap = (x: number, box: DOMRect) => {
    const g = gesture.current;
    const third = (x - box.left) / box.width;
    const side = third < 0.35 ? "left" : third > 0.65 ? "right" : "middle";
    const now = Date.now();
    const again = side !== "middle" && side === g.lastSide && now - g.lastTap < (g.skipped ? 700 : DOUBLE_TAP);
    g.lastTap = now;
    g.lastSide = side;
    clearTimeout(g.tap);
    if (again) {
      g.skipped += 10;
      // Out of the way of the skip mark.
      setAwake(false);
      return seekBy(side === "left" ? -10 : 10, g.skipped);
    }
    g.skipped = 0;
    const show = () => {
      if (!awake) return wake();
      clearTimeout(hideTimer.current);
      setAwake(false);
    };
    if (side === "middle") show();
    else g.tap = setTimeout(show, DOUBLE_TAP);
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g.fingers.has(e.pointerId)) return;
    const pinch = g.spread ? spreadOf(g.fingers) / g.spread : 0;
    g.fingers.delete(e.pointerId);
    release();
    if (pinch) {
      g.spread = 0;
      if (full && pinch > 1.15) setFill(true);
      if (full && pinch < 0.87) setFill(false);
      return;
    }
    if (g.held || g.fingers.size) return;
    if (g.moved) {
      const dy = e.clientY - g.y;
      if (full && e.pointerType !== "mouse" && dy > 80 && dy > Math.abs(e.clientX - g.x) * 1.5) void fullScreen();
      return;
    }
    if (e.pointerType === "mouse") act({ do: "toggle" });
    else tap(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const ended = () => {
    if (loop) {
      onEnded(false);
      seekTo(0);
      return void video.current?.play().catch(() => {});
    }
    const stop = sleep === "end";
    if (stop) setSleep(null);
    setOver(true);
    setAwake(true);
    onEnded(prefs.autoplay && !stop);
  };

  const PlayIcon = over ? RotateCcw : paused ? Play : Pause;
  const playLabel = over ? "Watch again" : paused ? "Play" : "Pause";
  const playIcon = <PlayIcon fill={over ? "none" : "currentColor"} aria-hidden />;
  const VolumeIcon = prefs.muted || !prefs.volume ? VolumeX : prefs.volume < 0.5 ? Volume1 : Volume2;
  const mute = (
    <Press label={prefs.muted ? "Unmute" : "Mute"} keys="m" onClick={() => change({ muted: !prefs.muted, volume: prefs.volume || 0.5 })}>
      <VolumeIcon aria-hidden />
    </Press>
  );
  const clockButton = (
    <button type="button" onClick={() => setLeft((x) => !x)} title={left ? "Show time played" : "Show time left"} className="min-h-[44px] rounded-full px-2 text-[14px] tabular-nums text-white outline-none focus-visible:ring-2 focus-visible:ring-white">
      {left ? `-${clock(Math.max(0, Math.floor(duration - time)))}` : clock(Math.floor(time))} / {clock(Math.floor(duration))}
    </button>
  );
  const autoplay = (
    <button type="button" role="switch" aria-checked={prefs.autoplay} aria-label="Autoplay next lesson" title={`Autoplay is ${prefs.autoplay ? "on" : "off"}`} onClick={() => change({ autoplay: !prefs.autoplay })} className="flex size-11 items-center justify-center rounded-full outline-none hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white">
      <Switch on={prefs.autoplay} />
    </button>
  );
  const captionButton = captions && (
    <Press label="Captions" keys="c" pressed={prefs.captions} onClick={() => change({ captions: !prefs.captions })}>
      {prefs.captions ? <Captions aria-hidden /> : <CaptionsOff aria-hidden />}
    </Press>
  );
  const gear = (
    <Press label="Settings" onClick={() => setMenu((x) => !x)}>
      <Settings aria-hidden />
    </Press>
  );
  const fullButton = (
    <Press label={full ? "Exit full screen" : "Full screen"} keys="f" onClick={() => void fullScreen()}>
      {full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
    </Press>
  );
  const seekBar = <SeekBar src={src} time={time} duration={duration} buffered={buffered} onSeek={seekTo} onScrub={setScrubbing} />;
  const live = visible ? "pointer-events-auto" : "pointer-events-none";

  return (
    <div className={cn("@container absolute inset-0 select-none overflow-hidden bg-black", !visible && !paused && "cursor-none")} onFocusCapture={wake} onPointerLeave={(e) => e.pointerType === "mouse" && !paused && setAwake(false)}>
      <video
        ref={video}
        src={src}
        autoPlay
        playsInline
        aria-label={title}
        className={cn("absolute inset-0 size-full", fill ? "object-cover" : "object-contain")}
        onLoadStart={() => {
          setTime(0);
          setBuffered(0);
          setOver(false);
          setWaiting(true);
        }}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          onLoaded(e.currentTarget);
        }}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onProgress={(e) => {
          const b = e.currentTarget.buffered;
          if (b.length) setBuffered(b.end(b.length - 1));
        }}
        onPlay={() => {
          setPaused(false);
          setOver(false);
          wake();
        }}
        onPause={() => {
          setPaused(true);
          setAwake(true);
          clearTimeout(hideTimer.current);
        }}
        onWaiting={() => setWaiting(true)}
        onCanPlay={() => setWaiting(false)}
        onPlaying={() => {
          setWaiting(false);
          onPlaying();
        }}
        onError={(e) => onError(e.currentTarget.currentTime)}
        onEnded={ended}
      >
        {captions && <track key={captions} ref={track} kind="captions" src={captions} srcLang="en" label="English" />}
      </video>

      {/* The picture itself: click or tap, double tap, press and hold, pinch, swipe down. */}
      <div
        data-testid="video-surface"
        className={cn("absolute inset-0", full ? "touch-none" : "touch-manipulation")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={(e) => {
          gesture.current.fingers.delete(e.pointerId);
          release();
        }}
        onDoubleClick={() => !touch && void fullScreen()}
        onContextMenu={(e) => {
          e.preventDefault();
          if (!touch) setMenu(true);
        }}
      />

      {waiting && !over && <Loader2 className="pointer-events-none absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 animate-spin text-white" aria-label="Loading" />}
      {fast && (
        <p role="status" className="pointer-events-none absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-[14px] font-semibold text-white">
          {FAST}× <ChevronsRight className="size-4" aria-hidden />
        </p>
      )}
      {flash && (
        <p className={cn("pointer-events-none absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 whitespace-nowrap rounded-[16px] bg-black/60 p-3 text-[14px] font-semibold text-white [&>svg]:size-7", flash.side === "left" ? "left-[18%]" : flash.side === "right" ? "left-[82%]" : "left-1/2", !flash.side && compact && visible && "hidden")}>
          {flash.icon}
          {flash.text}
        </p>
      )}

      {/* The controls. While hidden they let every tap through to the picture. */}
      <div className={cn("pointer-events-none absolute inset-0 transition-opacity duration-200", visible ? "opacity-100" : "opacity-0")}>
        <div className={cn("absolute inset-0", compact ? "bg-black/40" : "bg-gradient-to-t from-black/70 via-transparent via-40% to-transparent")} />
        {compact ? (
          <>
            <div className={cn("absolute inset-x-2 top-1 flex items-center justify-end", live)}>
              {full && <p className="min-w-0 flex-1 truncate pl-2 text-[14px] font-semibold text-white">{title}</p>}
              {autoplay}
              {castable && (
                <Press label="Play on TV" onClick={cast}>
                  <Cast aria-hidden />
                </Press>
              )}
              {captionButton}
              {gear}
            </div>
            <div className="absolute inset-0 flex items-center justify-center gap-8">
              <Press label="Previous lesson" onClick={() => onPrevious?.()} className={cn(live, "bg-black/40", !onPrevious && "invisible")}>
                <SkipBack fill="currentColor" aria-hidden />
              </Press>
              <Press big label={playLabel} onClick={toggle} className={cn(live, waiting && !over && "invisible")}>
                {playIcon}
              </Press>
              <Press label="Next lesson" onClick={() => onNext?.()} className={cn(live, "bg-black/40", !onNext && "invisible")}>
                <SkipForward fill="currentColor" aria-hidden />
              </Press>
            </div>
            <div className={cn("absolute inset-x-3 bottom-1", live)}>
              <div className="flex items-center">
                {clockButton}
                <span className="flex-1" />
                {mute}
                {fullButton}
              </div>
              <div className="-mt-1.5">{seekBar}</div>
            </div>
          </>
        ) : (
          <div className={cn("absolute inset-x-3 bottom-1", live)}>
            {seekBar}
            <div className="flex items-center gap-1">
              <Press label="Previous lesson" keys="Shift+P" onClick={() => onPrevious?.()} className={cn(!onPrevious && "hidden")}>
                <SkipBack fill="currentColor" aria-hidden />
              </Press>
              <Press label={playLabel} keys="k" onClick={toggle}>
                {playIcon}
              </Press>
              <Press label="Next lesson" keys="Shift+N" onClick={() => onNext?.()} className={cn(!onNext && "hidden")}>
                <SkipForward fill="currentColor" aria-hidden />
              </Press>
              <div className="group/volume flex items-center rounded-full pr-1">
                {mute}
                <input type="range" min={0} max={1} step={0.05} value={prefs.muted ? 0 : prefs.volume} aria-label="Volume" onChange={(e) => setVolume(Number(e.target.value))} className="h-1 w-0 cursor-pointer accent-white opacity-0 transition-[width,opacity] focus-visible:w-20 focus-visible:opacity-100 group-hover/volume:w-20 group-hover/volume:opacity-100" />
              </div>
              {clockButton}
              <span className="flex-1" />
              {autoplay}
              {captionButton}
              {gear}
              {castable && (
                <Press label="Play on TV" onClick={cast}>
                  <Cast aria-hidden />
                </Press>
              )}
              {canMini && (
                <Press label="Mini player" keys="i" onClick={() => void miniPlayer()}>
                  <PictureInPicture2 aria-hidden />
                </Press>
              )}
              {!full && (
                <Press label={wide ? "Default view" : "Wide view"} keys="t" onClick={onWide} className="max-lg:hidden">
                  <RectangleHorizontal className={cn(wide && "scale-75")} aria-hidden />
                </Press>
              )}
              {fullButton}
            </div>
          </div>
        )}
      </div>

      {prefs.captions && cue && !scrubbing && (
        <p className={cn("pointer-events-none absolute inset-x-4 text-center transition-[bottom]", visible ? (compact ? full ? "bottom-[72px]" : "bottom-[58px]" : "bottom-20") : "bottom-[5%]")}>
          <span className={cn("whitespace-pre-line rounded-[4px] bg-black/75 box-decoration-clone px-2 py-0.5 leading-[1.5] text-white", CAPTION_TEXT[prefs.captionSize])}>{cue}</span>
        </p>
      )}

      {menu && !locked && (
        <SettingsMenu
          prefs={prefs}
          onPrefs={change}
          hasCaptions={!!captions}
          loop={loop}
          onLoop={() => setLoop((x) => !x)}
          sleep={sleep}
          onSleep={setSleep}
          onMini={compact && canMini ? () => void miniPlayer() : undefined}
          onLock={touch ? () => setLocked(true) : undefined}
          tall={touch}
          onClose={() => {
            setMenu(false);
            wake();
          }}
        />
      )}
      {locked && (
        <div className="absolute inset-0 touch-none" onClick={wake}>
          {awake && (
            <button type="button" onClick={() => setLocked(false)} className="absolute bottom-6 left-1/2 flex min-h-[44px] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-5 text-[14px] font-semibold text-ink">
              <LockOpen className="size-4" aria-hidden /> Unlock screen
            </button>
          )}
        </div>
      )}
    </div>
  );
}
