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
  /** Only ever the learner's own press: a video starts with sound until they mute one, and again once they unmute. */
  muted: boolean;
  speed: number;
  captions: boolean;
  captionSize: CaptionSize;
  /** Start the next lesson when one ends. */
  autoplay: boolean;
  /** Sound without the picture. */
  audioOnly: boolean;
}
export const DEFAULT_PREFS: PlayerPrefs = { volume: 1, muted: false, speed: 1, captions: true, captionSize: "medium", autoplay: true, audioOnly: false };

/** Reads saved choices; anything missing or odd falls back to its default. */
export function parsePrefs(raw: string | null): PlayerPrefs {
  let p: Partial<Record<keyof PlayerPrefs, unknown>> = {};
  try {
    const v: unknown = JSON.parse(raw ?? "{}");
    if (v && typeof v === "object") p = v;
  } catch {
    // Unreadable: the defaults.
  }
  const flag = (k: "muted" | "captions" | "autoplay" | "audioOnly") => (typeof p[k] === "boolean" ? p[k] : DEFAULT_PREFS[k]);
  const muted = flag("muted");
  return {
    // Unmuted but at nothing would start in silence that nobody asked for.
    volume: typeof p.volume === "number" && p.volume >= 0 && p.volume <= 1 && (p.volume || muted) ? p.volume : DEFAULT_PREFS.volume,
    muted,
    speed: SPEEDS.find((s) => s === p.speed) ?? DEFAULT_PREFS.speed,
    captions: flag("captions"),
    captionSize: CAPTION_SIZES.find((s) => s === p.captionSize) ?? DEFAULT_PREFS.captionSize,
    autoplay: flag("autoplay"),
    audioOnly: flag("audioOnly"),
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

export interface Cue {
  from: number;
  to: number;
  text: string;
}
/** A lesson's captions (WebVTT) as lines with their times, so they show with the sound alone too. */
export function parseCues(vtt: string | null): Cue[] {
  const seconds = (t: string) => t.split(":").reduce((n, x) => n * 60 + Number(x.replace(",", ".")), 0);
  return (vtt ?? "").split(/\r?\n\s*\r?\n/).flatMap((block) => {
    const lines = block.trim().split(/\r?\n/);
    const at = lines.findIndex((l) => l.includes("-->"));
    if (at < 0) return [];
    const m = /^([\d:.,]+)\s+-->\s+([\d:.,]+)/.exec(lines[at].trim());
    const text = lines
      .slice(at + 1)
      .join("\n")
      .replace(/<[^>]*>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&");
    return m && text ? [{ from: seconds(m[1]), to: seconds(m[2]), text }] : [];
  });
}
export const cueAt = (cues: readonly Cue[], time: number) =>
  cues
    .filter((c) => time >= c.from && time < c.to)
    .map((c) => c.text)
    .join("\n");
