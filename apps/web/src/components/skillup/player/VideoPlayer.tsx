"use client";
import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type RefObject } from "react";
import { Captions, CaptionsOff, Cast, ChevronDown, ChevronsLeft, ChevronsRight, Headphones, Loader2, LockOpen, Maximize, Minimize, Pause, PictureInPicture2, Play, RectangleHorizontal, RotateCcw, Settings, Share2, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { clock } from "@/domain/skills/courses";
import { cueAt, keyAction, parseCues, speedLabel, stepSpeed, type PlayerAction, type PlayerPrefs } from "@/domain/skills/player";
import { cn } from "@/lib/cn";
import { SeekBar } from "./SeekBar";
import { SettingsMenu, Switch, type Sleep } from "./SettingsMenu";
import { branded } from "@/lib/brand/current";
import type { Still } from "../watch/store";

/** What Safari on iPhone and iPad offers in place of the standard calls. */
type AppleVideo = HTMLVideoElement & { webkitDisplayingFullscreen?: boolean; webkitCurrentPlaybackTargetIsWireless?: boolean; webkitEnterFullscreen?: () => void; webkitShowPlaybackTargetPicker?: () => void };
/** Phones turn sideways for full screen where the browser lets a page ask. */
type Turnable = ScreenOrientation & { lock?: (to: "landscape") => Promise<void> };

/** Sets values on a player; the one place that writes to them. */
const put = (el: HTMLMediaElement | null, to: Partial<Pick<HTMLMediaElement, "currentTime" | "volume" | "muted" | "playbackRate" | "defaultPlaybackRate" | "src">>) => void (el && Object.assign(el, to));

const HIDE_AFTER = 3000;
const DOUBLE_TAP = 300;
const HOLD = 500;
const FAST = 2;
/** While it plays, its place is told this often, in case the device stops without a word; pausing and leaving tell it at once. */
const TELL_PLACE_MS = 5 * 60_000;
const CAPTION_TEXT = { small: "text-[clamp(11px,2.2cqw,20px)]", medium: "text-[clamp(13px,3cqw,28px)]", large: "text-[clamp(16px,4cqw,38px)]" } as const;

/** What the page around the player may ask of it. */
export interface PlayerControl {
  /** Pauses it, and says where it is and how to go on: `resume` does nothing if it wasn't playing. */
  hold: () => { at: number; resume: () => void };
  /** Plays it, from the learner's own press. */
  start: () => void;
  /** Plays, pauses or, at its end, plays again. */
  toggle: () => void;
  /** Tells the page the second it's at, at once. */
  save: () => void;
}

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
 *
 * A phone pauses video when it locks or another app opens, but not sound (owner, 2026-12-23: "both video and audio mode
 * should be able to play on lock screen as well as in background"). So on touch devices, and in audio-only mode, the
 * lesson's own sound file leads: every control works on it, and the video, muted, keeps step while it can be seen.
 */
export function VideoPlayer({
  shell,
  audio,
  sound,
  prefs,
  onPrefs: change,
  src,
  captions,
  words,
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
  onRunning,
  onError,
  onEnded,
  startAt,
  resting,
  restAt,
  onStart,
  onLeft,
  control,
  onShare,
  id,
  small,
  onSmall,
  onStill,
}: {
  /** The box that goes full screen; it outlives each lesson, so the next one stays full screen. */
  shell: RefObject<HTMLDivElement | null>;
  /** The sound's own player; it outlives each lesson, so the next one may start by itself on a locked phone. */
  audio: RefObject<HTMLAudioElement | null>;
  /** This lesson's sound: null while it isn't here (or isn't wanted), "failed" when it can't be had. */
  sound: string | "failed" | null;
  prefs: PlayerPrefs;
  onPrefs: (c: Partial<PlayerPrefs>) => void;
  src: string;
  captions: string | null;
  /** The captions' own text. */
  words: string | null;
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
  /** Whether the lesson is moving, by its video or its sound: not while paused or loading. */
  onRunning: (running: boolean) => void;
  /** The video stopped loading, this many seconds in. */
  onError: (at: number) => void;
  onEnded: (advance: boolean) => void;
  /** The second to start this lesson at. */
  startAt: () => number;
  /** Not started yet: it waits at `restAt` with its controls showing. */
  resting: boolean;
  restAt: number;
  /** Started by a control here, not by the page. */
  onStart: () => void;
  /** Paused, or the page hidden or left: the second it's at. Told only when that has moved. */
  onLeft: (at: number) => void;
  control?: Ref<PlayerControl>;
  /** Absent where the lesson can't be shared. */
  onShare?: () => void;
  /** The lesson, unlike any other course's. */
  id: string;
  /** In the small window its controls, captions and keys are away: the window has its own. */
  small: boolean;
  onSmall?: () => void;
  onStill: (still: Still) => void;
}) {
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
  const [castable, setCastable] = useState(false);
  /** The sound file that leads, once it has taken over from the video. */
  const [led, setLed] = useState<string | null>(null);
  /** The video whose length and place are known. */
  const [loaded, setLoaded] = useState("");
  /** On a TV the video plays with its own sound. */
  const [casting, setCasting] = useState(false);
  /** Started without its sound, at this second, because the browser allows sound only after a tap. */
  const [hushed, setHushed] = useState<number | null>(null);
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
  const soundUrl = casting || !sound || sound === "failed" ? null : sound;
  const leading = !!soundUrl && led === soundUrl;
  const audioOnly = prefs.audioOnly && sound !== "failed" && !casting;
  // With the sound alone the video isn't loaded at all, except to carry its place over when the learner switches.
  const film = audioOnly && (leading || loaded !== src) ? undefined : src;
  const main = (): HTMLMediaElement | null => (leading ? audio.current : video.current);
  const cues = useMemo(() => parseCues(words), [words]);
  const cue = cueAt(cues, time);
  // On touch a tap may hide the controls while paused; with a mouse they stay until it plays.
  const visible = !small && !locked && hushed === null && (resting || awake || menu || scrubbing || (paused && !touch));

  /** Brings the muted video to where the sound is. */
  const follow = () => {
    const [a, v] = [audio.current, video.current];
    if (!leading || !a || !v || !film || busy || !v.readyState || (document.hidden && !document.pictureInPictureElement)) return;
    if (!v.seeking && Math.abs(v.currentTime - a.currentTime) > (a.paused ? 0.02 : 0.3)) put(v, { currentTime: a.currentTime });
    if (a.paused || a.currentTime > v.duration - 0.3) {
      if (!v.paused && a.paused) v.pause();
    } else if (v.paused) void v.play().catch(() => {});
  };
  /** Whether the video holds this lesson's place, asked again after a wait. */
  const holds = useRef(false);
  useEffect(() => {
    holds.current = !busy && loaded === src;
  }, [busy, loaded, src]);
  /** The sound file takes over from the video, from the same moment. */
  const lead = async () => {
    const [a, v] = [audio.current, video.current];
    if (!a || !soundUrl || leading) return;
    const carry = v && holds.current;
    if (carry) put(a, { currentTime: v.currentTime });
    else if (startAt()) put(a, { currentTime: startAt() });
    let allowed = true;
    // Paused by the learner, it stays so; a video only about to start counts as playing.
    if (!carry || !v.paused || !v.played.length) await a.play().catch(() => (allowed = false));
    // The learner moved on while it was starting.
    if (a.src !== soundUrl) return;
    // Refused without a tap: the video goes on with its own sound, and the next tap tries again.
    if (!allowed && !audioOnly) return;
    if (v && holds.current) {
      // The learner may have skipped or paused while it was starting; a phone's own pause, on locking, doesn't count.
      if (Math.abs(v.currentTime - a.currentTime) > 0.3) put(a, { currentTime: v.currentTime });
      if (v.paused && v.played.length && !document.hidden) a.pause();
    }
    put(v, { muted: true });
    setLed(soundUrl);
    if (audioOnly) setLoaded("");
    setTime(a.currentTime);
    setDuration(a.duration || 0);
    setPaused(a.paused);
    setOver(false);
    setWaiting(false);
    if (!a.paused) {
      wake();
      onPlaying();
    }
  };
  /** The second this lesson has reached, and whether that's news to the page. */
  const spot = useRef({ at: 0, news: false });
  const reached = (at: number) => {
    setTime(at);
    if (!resting && (leading || !busy)) spot.current = { at, news: true };
  };
  /** Tells the page the second they've reached, once each. */
  const tell = () => {
    if (!spot.current.news) return;
    spot.current.news = false;
    onLeft(spot.current.at);
  };
  /** Tells the phone's lock screen where the lesson is. */
  const place = () => {
    const m = main();
    if (!m || !leading || !Number.isFinite(m.duration)) return;
    try {
      navigator.mediaSession.playbackState = m.paused ? "paused" : "playing";
      navigator.mediaSession.setPositionState({ duration: m.duration, position: Math.min(m.currentTime, m.duration), playbackRate: m.playbackRate });
    } catch {
      // This browser shows no position.
    }
  };

  /** The tap that gives it its sound; one that has only just begun begins again, so none of it is missed. */
  const unhush = () => {
    const v = video.current;
    put(v, { muted: prefs.muted, ...(v && hushed !== null && v.currentTime - hushed < 20 ? { currentTime: hushed } : {}) });
    setHushed(null);
    void v?.play().catch(() => {});
    wake();
  };
  const toggle = () => {
    const v = main();
    if (!v) return;
    if (resting) onStart();
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
    wake();
  };
  useImperativeHandle(control, () => ({
    start: () => void main()?.play().catch(() => {}),
    hold: () => {
      const m = main();
      const playing = !!m && !m.paused;
      m?.pause();
      return { at: m && !over ? m.currentTime : 0, resume: () => void (playing && m.play().catch(() => {})) };
    },
    toggle,
    save: () => {
      const m = main();
      if (m && !over) reached(m.currentTime);
      tell();
    },
  }));
  const seekTo = (t: number) => {
    const v = main();
    if (!v || !Number.isFinite(v.duration)) return;
    put(v, { currentTime: Math.min(Math.max(0, t), v.duration) });
    reached(v.currentTime);
    setOver(false);
  };
  const seekBy = (by: number, total = Math.abs(by)) => {
    const v = main();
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
  const floatOver = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else {
        await video.current?.requestPictureInPicture();
        // The browser's window floats over the page, so an empty full screen mustn't stay behind it.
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
  const canFloat = !audioOnly && typeof document !== "undefined" && document.pictureInPictureEnabled;

  const act = (a: PlayerAction) => {
    const v = main();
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
        if (!onSmall) return canFloat ? void floatOver() : undefined;
        return resting ? undefined : full ? void document.exitFullscreen().then(onSmall, () => {}) : onSmall();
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
    // The rest of the app has the keyboard while the video is in its small window.
    if (small && !inside) return;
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
    const same = { volume: prefs.volume, defaultPlaybackRate: prefs.speed, playbackRate: fast ? FAST : prefs.speed };
    put(video.current, { ...same, muted: leading || prefs.muted || hushed !== null });
    put(audio.current, { ...same, muted: prefs.muted });
  }, [audio, soundUrl, leading, film, prefs.volume, prefs.muted, prefs.speed, fast, hushed]);
  useEffect(() => {
    if (busy) video.current?.pause();
  }, [busy]);

  // Opened by a link from another app, with nothing tapped yet, a browser may refuse sound: it starts without, and says so.
  // Refused even then (a phone saving power), it waits with its Play button.
  const cold = useEffectEvent(async () => {
    const v = video.current;
    if (!v || leading || !v.paused || navigator.userActivation?.hasBeenActive !== false) return;
    const refused = await v.play().then(() => false, (e: unknown) => (e as DOMException)?.name === "NotAllowedError");
    if (!refused || !v.paused) return;
    // Said before it plays, so nothing else gives the sound back while it opens.
    setHushed(startAt());
    put(v, { muted: true });
    await v.play().catch(() => setHushed(null));
  });
  useEffect(() => {
    if (!resting && !busy && film) void cold();
  }, [resting, busy, film]);

  // Captions are drawn here, so they rise above the controls; the iPhone's own full screen draws them itself.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const enter = () => {
      if (track.current && prefs.captions) track.current.track.mode = "showing";
    };
    const exit = () => {
      if (track.current) track.current.track.mode = "hidden";
    };
    // A phone set to show captions everywhere turns the video's own on too, at its very edge and over these.
    const own = () => {
      if (track.current?.track.mode === "showing" && !(v as AppleVideo).webkitDisplayingFullscreen) exit();
    };
    own();
    v.textTracks.addEventListener("change", own);
    v.addEventListener("webkitbeginfullscreen", enter);
    v.addEventListener("webkitendfullscreen", exit);
    return () => {
      v.removeEventListener("webkitbeginfullscreen", enter);
      v.removeEventListener("webkitendfullscreen", exit);
      v.textTracks.removeEventListener("change", own);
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
  }, [film]);
  useEffect(() => {
    const v = video.current as AppleVideo | null;
    const remote = v?.remote;
    const on = () => setCasting(true);
    const off = () => setCasting(false);
    const apple = () => setCasting(!!v?.webkitCurrentPlaybackTargetIsWireless);
    remote?.addEventListener("connect", on);
    remote?.addEventListener("disconnect", off);
    v?.addEventListener("webkitcurrentplaybacktargetiswirelesschanged", apple);
    return () => {
      remote?.removeEventListener("connect", on);
      remote?.removeEventListener("disconnect", off);
      v?.removeEventListener("webkitcurrentplaybacktargetiswirelesschanged", apple);
    };
  }, []);
  const rest = useEffectEvent(() => main()?.pause());
  useEffect(() => {
    if (typeof sleep !== "number") return;
    const t = setTimeout(() => {
      rest();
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

  // Where they are, for when they come back.
  const tellPlace = useEffectEvent(() => tell());
  useEffect(() => {
    // Another lesson: the last one's place isn't its.
    spot.current = { at: 0, news: false };
  }, [id]);
  useEffect(() => {
    const leave = () => tellPlace();
    const hidden = () => document.hidden && leave();
    // Ahead of the account's own save on leaving (store/remoteStorage.ts), so the place goes with it.
    document.addEventListener("visibilitychange", hidden, true);
    window.addEventListener("pagehide", leave, true);
    const timer = setInterval(leave, TELL_PLACE_MS);
    return () => {
      document.removeEventListener("visibilitychange", hidden, true);
      window.removeEventListener("pagehide", leave, true);
      clearInterval(timer);
      leave();
    };
  }, []);
  // The learner opened it from the page: it plays from where it waits. The place may still move while it does, once the
  // account's newer copy arrives.
  const rested = useRef(resting);
  const awaitAt = useEffectEvent(() => {
    const v = video.current;
    if (resting && v?.readyState && Math.abs(v.currentTime - restAt) > 1) put(v, { currentTime: restAt });
  });
  useEffect(() => awaitAt(), [restAt]);

  // The phone's lock screen, notification and headset buttons.
  const begin = useEffectEvent(() => void main()?.play().catch(() => {}));
  const goTo = useEffectEvent((t: number) => seekTo(t));
  const media = useEffectEvent((a: PlayerAction) => act(a));
  const hasNext = !!onNext;
  const hasPrevious = !!onPrevious;
  useEffect(() => {
    const s = navigator.mediaSession;
    if (!s || typeof MediaMetadata === "undefined") return;
    s.metadata = new MediaMetadata({ title, artist: branded("WonderWorks Skill Up"), artwork: picture ? [{ src: picture, sizes: "640x360", type: "image/webp" }] : [] });
    const set = (name: MediaSessionAction, f: MediaSessionActionHandler | null) => {
      try {
        s.setActionHandler(name, f);
      } catch {
        // This browser doesn't know that button.
      }
    };
    // The video looks after these itself; the sound file and the video together need to be told apart.
    if (leading) {
      set("play", () => begin());
      set("pause", () => rest());
      set("seekto", (d) => typeof d.seekTime === "number" && goTo(d.seekTime));
    }
    set("seekbackward", () => media({ do: "seek", by: -10 }));
    set("seekforward", () => media({ do: "seek", by: 10 }));
    set("previoustrack", hasPrevious ? () => media({ do: "previous" }) : null);
    set("nexttrack", hasNext ? () => media({ do: "next" }) : null);
    return () => {
      s.metadata = null;
      for (const n of ["play", "pause", "seekto", "seekbackward", "seekforward", "previoustrack", "nexttrack"] as const) set(n, null);
    };
  }, [title, picture, hasNext, hasPrevious, leading]);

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
      if (main()?.paused) return;
      g.held = true;
      setFast(true);
    }, HOLD);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") wake();
    const g = gesture.current;
    if (!g.fingers.has(e.pointerId)) return;
    g.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Held and then pulled down: it's on its way to the small window, at its own speed.
    if (g.held && !full && e.clientY - g.y > 24) {
      release();
      g.held = false;
      g.moved = true;
    }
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
    if (e.pointerType === "mouse" || resting) act({ do: "toggle" });
    else tap(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const ended = () => {
    if (loop) {
      onEnded(false);
      seekTo(0);
      return void main()?.play().catch(() => {});
    }
    const stop = sleep === "end";
    spot.current.news = false;
    if (stop) setSleep(null);
    setOver(true);
    setAwake(true);
    onEnded(prefs.autoplay && !stop);
  };

  // ---- the sound file ----
  const again = useEffectEvent(() => void main()?.play().catch(() => {}));
  useEffect(() => {
    if (replay) again();
  }, [replay]);
  useEffect(() => {
    if (rested.current && !resting && !busy) again();
    rested.current = resting;
  }, [resting, busy]);
  const takeOver = useEffectEvent(() => void lead());
  const keepStep = useEffectEvent(() => {
    follow();
    place();
  });
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    if (!soundUrl) return a.pause();
    const known = () => takeOver();
    a.addEventListener("loadedmetadata", known, { once: true });
    put(a, { src: soundUrl });
    return () => a.removeEventListener("loadedmetadata", known);
  }, [audio, soundUrl]);
  const heard = useEffectEvent((e: Event) => {
    const a = audio.current;
    if (!a || !leading) return;
    if (e.type === "timeupdate") {
      reached(a.currentTime);
      return follow();
    }
    if (e.type === "ended") return ended();
    if (e.type === "playing") return onPlaying();
    if (e.type === "play") {
      setPaused(false);
      setOver(false);
      wake();
    }
    if (e.type === "pause") {
      setPaused(true);
      setAwake(true);
      clearTimeout(hideTimer.current);
      if (!a.ended) tellPlace();
    }
    keepStep();
  });
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const f = (e: Event) => heard(e);
    const types = ["timeupdate", "play", "playing", "pause", "seeked", "ratechange", "ended"];
    types.forEach((t) => a.addEventListener(t, f));
    return () => types.forEach((t) => a.removeEventListener(t, f));
  }, [audio]);
  useEffect(() => {
    // The video's file is let go when only the sound is wanted.
    if (!film) video.current?.load();
    keepStep();
    const seen = () => keepStep();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [film, leading, busy]);

  // The sound is here whole, so once it leads there's nothing to wait for.
  const loading = !resting && !leading && ((waiting && !over) || audioOnly);
  const running = !paused && !over && (leading || (!busy && !loading));
  const tellRunning = useEffectEvent((on: boolean) => onRunning(on));
  useEffect(() => {
    tellRunning(running);
    return () => tellRunning(false);
  }, [running]);
  const still: Still = over ? "over" : paused && !(waiting && !resting) ? "paused" : "playing";
  const tellStill = useEffectEvent((to: Still) => onStill(to));
  useEffect(() => tellStill(still), [still]);
  // Shrunk, whatever was open over it is closed.
  const [wasSmall, setWasSmall] = useState(small);
  if (small !== wasSmall) {
    setWasSmall(small);
    setMenu(false);
    setLocked(false);
    setFast(false);
    // They've pressed or pulled something, so the browser lets it have its sound.
    setHushed(null);
  }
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
  const listen = (
    <Press label="Audio only" pressed={prefs.audioOnly} onClick={() => change({ audioOnly: !prefs.audioOnly })} className={cn(prefs.audioOnly && "bg-white/25")}>
      <Headphones aria-hidden />
    </Press>
  );
  const shareButton = onShare && (
    <Press label="Share this lesson" onClick={onShare}>
      <Share2 aria-hidden />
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
  const seekBar = <SeekBar src={film} time={time} duration={duration} buffered={buffered} onSeek={seekTo} onScrub={setScrubbing} />;
  const live = visible ? "pointer-events-auto" : "pointer-events-none";

  return (
    <div className={cn("@container absolute inset-0 select-none overflow-hidden bg-black", !visible && !paused && !small && "cursor-none")} onFocusCapture={wake} onClickCapture={() => soundUrl && !leading && void lead()} onPointerLeave={(e) => e.pointerType === "mouse" && !paused && setAwake(false)}>
      <video
        ref={video}
        src={film}
        autoPlay={!leading && !resting}
        preload={resting ? "metadata" : undefined}
        poster={picture ?? undefined}
        playsInline
        aria-label={title}
        className={cn("absolute inset-0 size-full", audioOnly && "invisible", fill ? "object-cover" : "object-contain")}
        onLoadStart={() => {
          if (leading || !film) return;
          setTime(0);
          setBuffered(0);
          setOver(false);
          setWaiting(true);
        }}
        onLoadedMetadata={(e) => {
          setLoaded(src);
          onLoaded(e.currentTarget);
          if (leading) return follow();
          setDuration(e.currentTarget.duration);
        }}
        onDurationChange={(e) => !leading && film && setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => !leading && film && reached(e.currentTarget.currentTime)}
        onSeeked={(e) => {
          // Moved in the iPhone's own full screen: the sound goes with it.
          const v = e.currentTarget as AppleVideo;
          if (leading && v.webkitDisplayingFullscreen && Math.abs(v.currentTime - (audio.current?.currentTime ?? 0)) > 1) seekTo(v.currentTime);
        }}
        onProgress={(e) => {
          const b = e.currentTarget.buffered;
          if (b.length) setBuffered(b.end(b.length - 1));
        }}
        onPlay={(e) => {
          if (leading) {
            if ((e.currentTarget as AppleVideo).webkitDisplayingFullscreen) void audio.current?.play().catch(() => {});
            return;
          }
          // By the browser's own controls: a headset, its floating window.
          if (resting) onStart();
          setPaused(false);
          setOver(false);
          wake();
        }}
        onPause={(e) => {
          if (leading) {
            // Paused by the learner in the iPhone's own full screen; a pause by the phone itself leaves the sound going.
            if ((e.currentTarget as AppleVideo).webkitDisplayingFullscreen && !document.hidden && !e.currentTarget.ended) audio.current?.pause();
            return;
          }
          setPaused(true);
          setAwake(true);
          clearTimeout(hideTimer.current);
          if (!e.currentTarget.ended && !busy) {
            reached(e.currentTarget.currentTime);
            tell();
          }
        }}
        onWaiting={() => !leading && setWaiting(true)}
        onCanPlay={() => {
          setWaiting(false);
          follow();
        }}
        onPlaying={() => {
          if (leading) return;
          setWaiting(false);
          onPlaying();
        }}
        onError={(e) => film && onError(main()?.currentTime ?? e.currentTarget.currentTime)}
        onEnded={() => !leading && ended()}
      >
        {captions && <track key={captions} ref={track} kind="captions" src={captions} srcLang="en" label="English" />}
      </video>

      {audioOnly && (
        <div className="absolute inset-0 bg-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {picture && <img src={picture} alt="" className="size-full object-contain opacity-60" />}
          <p className={cn("absolute flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-[12px] font-semibold text-white", small ? "bottom-2 left-2" : "left-3 top-3")}>
            <Headphones className="size-4" aria-hidden /> Audio only
          </p>
        </div>
      )}

      {prefs.audioOnly && sound === "failed" && (
        <p role="status" className="pointer-events-none absolute left-1/2 top-14 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/70 px-3 py-1 text-[12px] font-semibold text-white">
          Audio only isn&apos;t available. Playing the video.
        </p>
      )}

      {/* The picture itself: click or tap, double tap, press and hold, pinch, swipe down. */}
      <div
        data-testid="video-surface"
        data-lead={leading ? "audio" : "video"}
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

      {loading && <Loader2 className="pointer-events-none absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 animate-spin text-white" aria-label="Loading" />}
      {small && (
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-white/30">
          <span className="block h-full bg-brand-500" style={{ width: `${duration ? Math.min(100, (time / duration) * 100) : 0}%` }} />
        </span>
      )}
      {fast && (
        <p role="status" className="pointer-events-none absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 px-3 py-1 text-[14px] font-semibold text-white">
          {FAST}× <ChevronsRight className="size-4" aria-hidden />
        </p>
      )}
      {flash && !small && (
        <p className={cn("pointer-events-none absolute top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 whitespace-nowrap rounded-[16px] bg-black/60 p-3 text-[14px] font-semibold text-white [&>svg]:size-7", flash.side === "left" ? "left-[18%]" : flash.side === "right" ? "left-[82%]" : "left-1/2", !flash.side && compact && visible && "hidden")}>
          {flash.icon}
          {flash.text}
        </p>
      )}

      {/* The controls. While hidden they let every tap through to the picture. */}
      <div inert={small} className={cn("pointer-events-none absolute inset-0 transition-opacity duration-200", visible ? "opacity-100" : "opacity-0", small && "hidden")}>
        <div className={cn("absolute inset-0", compact ? "bg-black/40" : "bg-gradient-to-t from-black/70 via-transparent via-40% to-transparent")} />
        {compact ? (
          <>
            <div className={cn("absolute inset-x-2 top-1 flex items-center justify-end", live)}>
              {full && !audioOnly && <p className="min-w-0 flex-1 truncate pl-2 text-[14px] font-semibold text-white">{title}</p>}
              {onSmall && !full && !resting && (
                <Press label="Small window" onClick={onSmall} className="mr-auto">
                  <ChevronDown aria-hidden />
                </Press>
              )}
              {autoplay}
              {castable && !audioOnly && (
                <Press label="Play on TV" onClick={cast}>
                  <Cast aria-hidden />
                </Press>
              )}
              {listen}
              {captionButton}
              {shareButton}
              {gear}
            </div>
            <div className="absolute inset-0 flex items-center justify-center gap-8">
              <Press label="Previous lesson" onClick={() => onPrevious?.()} className={cn(live, "bg-black/40", !onPrevious && "invisible")}>
                <SkipBack fill="currentColor" aria-hidden />
              </Press>
              <Press big label={playLabel} onClick={toggle} className={cn(live, (loading || resting) && "invisible")}>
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
              {listen}
              {captionButton}
              {shareButton}
              {gear}
              {castable && !audioOnly && (
                <Press label="Play on TV" onClick={cast}>
                  <Cast aria-hidden />
                </Press>
              )}
              {onSmall && !resting && (
                <Press label="Small window" keys="i" onClick={() => act({ do: "mini" })}>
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

      {over && !busy && onShare && !menu && !locked && !small && (
        <button type="button" onClick={onShare} className={cn("absolute left-1/2 flex min-h-[44px] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white px-5 text-[14px] font-semibold text-ink", compact ? "top-[calc(50%+36px)]" : "top-1/2 -translate-y-1/2")}>
          <Share2 className="size-4" aria-hidden /> Share this lesson
        </button>
      )}

      {hushed !== null && !small && !leading && !over && (
        <button type="button" onClick={unhush} aria-label="Tap for sound" className="absolute inset-0 outline-none [&:focus-visible>span]:ring-2">
          <span className="absolute left-3 top-3 flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 text-[14px] font-semibold text-ink shadow-lg ring-brand-500">
            <VolumeX className="size-5" aria-hidden /> Tap for sound
          </span>
        </button>
      )}

      {(prefs.captions || hushed !== null) && cue && !small && !resting && !scrubbing && !over && (
        <p className={cn("pointer-events-none absolute inset-x-4 text-center transition-[bottom]", visible ? (compact ? full ? "bottom-[72px]" : "bottom-[58px]" : "bottom-20") : "bottom-[max(5%,16px)]")}>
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
          onMini={canFloat ? () => void floatOver() : undefined}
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
