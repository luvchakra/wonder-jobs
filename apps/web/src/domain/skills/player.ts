/** The lesson player's rules (owner, 2026-12-23: "add all the controls that YouTube gives on a video"): speeds, keys and what a device remembers. */
export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const SLEEP_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export const CAPTION_SIZES = ["small", "medium", "large"] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export const speedLabel = (n: number) => (n === 1 ? "Normal" : `${n}×`);
/** The next speed up (1) or down (-1), staying within the list. */
export function stepSpeed(now: number, dir: 1 | -1): number {
  if (dir === 1) return SPEEDS.find((s) => s > now) ?? SPEEDS[SPEEDS.length - 1];
  return [...SPEEDS].reverse().find((s) => s < now) ?? SPEEDS[0];
}

/** What this device remembers between lessons. */
export interface PlayerPrefs {
  volume: number;
  muted: boolean;
  speed: number;
  captions: boolean;
  captionSize: CaptionSize;
  /** Start the next lesson when one ends. */
  autoplay: boolean;
}
export const DEFAULT_PREFS: PlayerPrefs = { volume: 1, muted: false, speed: 1, captions: true, captionSize: "medium", autoplay: true };

/** Reads saved choices; anything missing or odd falls back to its default. */
export function parsePrefs(raw: string | null): PlayerPrefs {
  let p: Partial<Record<keyof PlayerPrefs, unknown>> = {};
  try {
    const v: unknown = JSON.parse(raw ?? "{}");
    if (v && typeof v === "object") p = v;
  } catch {
    // Unreadable: the defaults.
  }
  const flag = (k: "muted" | "captions" | "autoplay") => (typeof p[k] === "boolean" ? p[k] : DEFAULT_PREFS[k]);
  return {
    volume: typeof p.volume === "number" && p.volume >= 0 && p.volume <= 1 ? p.volume : DEFAULT_PREFS.volume,
    muted: flag("muted"),
    speed: SPEEDS.find((s) => s === p.speed) ?? DEFAULT_PREFS.speed,
    captions: flag("captions"),
    captionSize: CAPTION_SIZES.find((s) => s === p.captionSize) ?? DEFAULT_PREFS.captionSize,
    autoplay: flag("autoplay"),
  };
}

export type PlayerAction =
  | { do: "toggle" | "mute" | "captions" | "full" | "wide" | "mini" | "next" | "previous" }
  | { do: "seek" | "volume" | "frame"; by: number }
  /** 0 to 1 of the way through. */
  | { do: "jump"; to: number }
  | { do: "speed"; dir: 1 | -1 };

/**
 * YouTube's own keyboard shortcuts (support.google.com/youtube/answer/7631406). `focus` is where the keyboard is: on the
 * player, on nothing in particular (page), or on something else, where the keys that scroll or press belong to that thing.
 */
export function keyAction(e: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean; shiftKey?: boolean }, focus: "player" | "page" | "other"): PlayerAction | null {
  if (e.ctrlKey || e.altKey || e.metaKey) return null;
  const { key } = e;
  if (e.shiftKey && key.toLowerCase() === "n") return { do: "next" };
  if (e.shiftKey && key.toLowerCase() === "p") return { do: "previous" };
  if (/^[0-9]$/.test(key)) return { do: "jump", to: Number(key) / 10 };
  if (focus !== "other") {
    if (key === " ") return { do: "toggle" };
    if (key === "ArrowLeft") return { do: "seek", by: -5 };
    if (key === "ArrowRight") return { do: "seek", by: 5 };
  }
  if (focus === "player") {
    if (key === "ArrowUp") return { do: "volume", by: 0.05 };
    if (key === "ArrowDown") return { do: "volume", by: -0.05 };
    if (key === "Home") return { do: "jump", to: 0 };
    if (key === "End") return { do: "jump", to: 1 };
  }
  switch (key.toLowerCase()) {
    case "k":
      return { do: "toggle" };
    case "j":
      return { do: "seek", by: -10 };
    case "l":
      return { do: "seek", by: 10 };
    case "m":
      return { do: "mute" };
    case "c":
      return { do: "captions" };
    case "f":
      return { do: "full" };
    case "t":
      return { do: "wide" };
    case "i":
      return { do: "mini" };
    case ",":
      return { do: "frame", by: -1 };
    case ".":
      return { do: "frame", by: 1 };
    case "<":
      return { do: "speed", dir: -1 };
    case ">":
      return { do: "speed", dir: 1 };
    default:
      return null;
  }
}
