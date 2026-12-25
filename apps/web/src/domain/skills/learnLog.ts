/**
 * What a member did in Skill Up, by day: lessons opened, time spent and lessons finished. Kept so the admin can see
 * which courses work (owner, 2026-12-23: "bring all metrics to help me understand what's working best and what can be
 * improved"). One small document per member (`wj.learnlog`), written only by the server and removed with the account.
 */
export interface LearnDay {
  /** By "<course>/<lesson>": times opened, seconds spent, times finished. */
  lessons: Record<string, [opens: number, seconds: number, finished: number]>;
  /** Of the day's seconds, those on a phone or tablet, and those with the sound alone. */
  touch: number;
  audio: number;
}
export type LearnLog = { days: Record<string, LearnDay> };

export interface LearnEvent {
  /** "<course>/<lesson>" */
  key: string;
  seconds: number;
  open: boolean;
  done: boolean;
  touch: boolean;
  audio: boolean;
}

/** Days kept per member; older ones go as they learn on. */
export const KEEP_DAYS = 365;
/** The most one report may add: the browser reports every five minutes or so. */
export const MAX_REPORT_SECONDS = 900;

/** The day in India, where the product is run from: "2026-12-23". */
export const dayOf = (at: Date) => new Date(at.getTime() + 330 * 60_000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function addToLog(log: LearnLog | undefined, e: LearnEvent, now: Date): LearnLog {
  const day = dayOf(now);
  const oldest = addDays(day, 1 - KEEP_DAYS);
  const days = Object.fromEntries(Object.entries(log?.days ?? {}).filter(([d]) => d >= oldest));
  const today = days[day] ?? { lessons: {}, touch: 0, audio: 0 };
  const seconds = Math.round(Math.min(MAX_REPORT_SECONDS, Math.max(0, e.seconds)));
  const [opens, spent, finished] = today.lessons[e.key] ?? [0, 0, 0];
  days[day] = {
    lessons: { ...today.lessons, [e.key]: [opens + (e.open ? 1 : 0), spent + seconds, finished + (e.done ? 1 : 0)] },
    touch: today.touch + (e.touch ? seconds : 0),
    audio: today.audio + (e.audio ? seconds : 0),
  };
  return { days };
}
