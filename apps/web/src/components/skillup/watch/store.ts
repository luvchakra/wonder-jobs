"use client";
import { create } from "zustand";
import type { Course, CourseLesson } from "@/domain/skills/courses";
import type { PlayerControl } from "../player/VideoPlayer";

/** A lesson started, which plays until it's closed, wherever the member goes in the app. */
export interface Watching {
  course: Course;
  lesson: CourseLesson;
  /** Opened from the learning path: going back to it keeps the path. */
  path: boolean;
  /** The second a shared link starts it at, for its first play. */
  start?: { lesson: string; at: number };
  /** Goes up each time the lesson already here is opened again. */
  replay: number;
  /** The course's last lesson has just ended on its page, with lessons following on. */
  ending: boolean;
}

/** The place for the video on a course's page, and the lesson waiting there to be played. */
export interface Place {
  el: HTMLElement;
  /** The part of the page the video stays in view beside. */
  within: HTMLElement;
  course: Course;
  lesson: CourseLesson;
  path: boolean;
  start?: { lesson: string; at: number };
  /** What the page does for the player. */
  page: { current: { share?: (l: CourseLesson) => void; read: (l: CourseLesson) => void; began: () => void } };
}

export type Still = "playing" | "paused" | "over";

interface WatchState {
  now: Watching | null;
  small: boolean;
  place: Place | null;
  /** The wide view, on a computer; until the page is left. */
  wide: boolean;
  /** A new number is a new player, at rest. */
  turn: number;
  /** Plays a lesson at its place on the course's page. */
  play: (course: Course, lesson: CourseLesson, more: { path: boolean; start?: Watching["start"] }) => void;
  /** Another lesson of the same course, wherever the video is. */
  follow: (lesson: CourseLesson) => void;
  setEnding: (on: boolean) => void;
  /** Its first moments are here: a shared link's start has done its work. */
  began: () => void;
  shrink: () => void;
  /** Back at its place on the page. */
  grow: () => void;
  /** Stops it, and keeps the second it was at. */
  close: () => void;
  /** A course's page is here. Its own video comes back to it. */
  arrive: (p: Place) => void;
  update: (p: Place) => void;
  /** The page is gone: a video that's playing goes on in the small window (owner, 2026-12-29), a paused one is closed. */
  leave: () => void;
  setWide: (on: boolean) => void;
}

/** The player's own controls, and whether it's moving; read when something happens, never drawn from. */
export const player: { control: PlayerControl | null; still: Still } = { control: null, still: "paused" };

export const useWatch = create<WatchState>((set, get) => ({
  now: null,
  small: false,
  place: null,
  wide: false,
  turn: 0,
  play: (course, lesson, { path, start }) => {
    const { now } = get();
    const same = now?.course.slug === course.slug && now.lesson.id === lesson.id;
    // The one it takes over from keeps its place.
    if (now && !same) player.control?.save();
    player.still = "playing";
    set({ small: false, now: { course, lesson, path, start: same ? undefined : start, replay: same ? now.replay + 1 : 0, ending: false } });
  },
  follow: (lesson) => set((s) => (s.now ? { now: { ...s.now, lesson, start: undefined, ending: false } } : {})),
  setEnding: (ending) => set((s) => (s.now && s.now.ending !== ending ? { now: { ...s.now, ending } } : {})),
  began: () => set((s) => (s.now?.start || s.now?.ending ? { now: { ...s.now, start: undefined, ending: false } } : {})),
  shrink: () => {
    player.control?.save();
    set((s) => (s.now ? { small: true } : {}));
  },
  grow: () => set({ small: false }),
  close: () => {
    player.control?.save();
    set((s) => ({ now: null, small: false, turn: s.turn + 1 }));
  },
  arrive: (place) => set((s) => ({ place, ...(s.now?.course.slug === place.course.slug ? { small: false } : {}) })),
  update: (place) => set({ place }),
  leave: () => {
    const { now, small } = get();
    if (now && !small) player.control?.save();
    if (now && !small && player.still === "playing") return set({ place: null, wide: false, small: true });
    set((s) => ({ place: null, wide: false, ...(now && !small ? { now: null, turn: s.turn + 1 } : {}) }));
  },
  setWide: (wide) => set({ wide }),
}));
