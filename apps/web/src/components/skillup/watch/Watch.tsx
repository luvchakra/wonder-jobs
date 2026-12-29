"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname, useRouter } from "next/navigation";
import { lessonKey, lessonsOf, type CourseLesson } from "@/domain/skills/courses";
import { placeIn } from "@/domain/skills/learningPath";
import { between, cornerFor, DRAG_STARTS, HOME, pulled, pullsDown, shownAs, shrinks, type Box, type Corner } from "@/domain/skills/smallWindow";
import { cn } from "@/lib/cn";
import { useCareerStore } from "@/store/career";
import { flushRemote } from "@/store/remoteStorage";
import { useUIStore } from "@/store/ui";
import { boxAtFoot } from "@/wonderworks/chrome/MobileNav";
import { learnHref, useLastLessons } from "../Courses";
import { LessonPlayer } from "../LessonPlayer";
import { finishedLearning } from "../learnTime";
import { UNDER_BAR } from "../pinned";
import { SmallControls } from "./SmallControls";
import { player, useWatch, type Still } from "./store";

/**
 * The small window's size and its gaps, by screen. On a phone it rests above the bottom bar and its raised round button; over
 * the page and its own bars, under the top bar's menus, the bottom bar and every dialog.
 */
const SIZES =
  "[--small-w:min(56vw,60vh,300px)] lg:[--small-w:360px] [--small-x:0.75rem] md:[--small-x:1.5rem] [--small-b:calc(var(--wj-mobile-nav-h)+1.75rem)] md:[--small-b:1.5rem] [--small-t:calc(var(--wj-top-h,4rem)-var(--wj-top-hidden,0px)+0.75rem)] lg:[--small-t:1.5rem]";
/** `foot`: something to type in or press is at the page's foot, and the window rests above it. */
const smallAt = (corner: Corner, foot: boolean, left: number): CSSProperties => ({
  position: "fixed",
  width: "var(--small-w)",
  height: "auto",
  aspectRatio: "16 / 9",
  zIndex: "25",
  top: corner.y === "top" ? "var(--small-t)" : "auto",
  bottom: corner.y === "bottom" ? `calc(var(--small-b) + ${foot ? "5.5rem" : "0px"})` : "auto",
  left: corner.x === "left" ? `calc(${left}px + var(--small-x))` : "auto",
  right: corner.x === "right" ? "var(--small-x)" : "auto",
});
const ON_PAGE = { position: "", width: "100%", height: "", aspectRatio: "", zIndex: "", top: "", bottom: "", left: "", right: "" };
const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Moves what's laid out at one box over from where it was seen last. */
const glide = (el: HTMLElement, from: Box, to: Box) => {
  if (!still() && from.width && to.width) el.animate([{ transform: shownAs(to, from) }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
};

/**
 * The app's course player: one, so its video never stops as it goes from the course's page to the small window and back.
 * Only where it's drawn changes. On the page it lies exactly over the page's own place for it (VideoPlace) and scrolls or
 * stays in view with it; in the small window it's fixed to a corner. Everything it saves is saved here, in either.
 */
export function Watch() {
  const { now, small, place, wide, turn } = useWatch();
  const router = useRouter();
  const pathname = usePathname();
  const barAtFoot = useUIStore((s) => s.bottomBars > 0);
  const foot = barAtFoot || boxAtFoot(pathname);
  const anchor = useRef<HTMLDivElement>(null);
  const hold = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const corner = useRef<Corner>(HOME);
  /** How it was drawn last: nothing glides in from nowhere. */
  const drawn = useRef<"page" | "small" | null>(null);
  /** The keyboard was on a button that's now gone. */
  const refocus = useRef(false);
  const [state, setState] = useState<{ still: Still; stuck: boolean }>({ still: "paused", stuck: false });
  const [floating, setFloating] = useState(false);
  const mode = now && small ? "small" : place ? "page" : null;
  const shown = now ?? place;

  // ---- where it's drawn ----
  /** `move`: it's going somewhere else, and glides there. Otherwise what's around it changed, and a glide or a thumb goes on. */
  const lay = useEffectEvent((move: boolean) => {
    const el = box.current;
    if (!el || !anchor.current || !hold.current) return;
    const from = move && drawn.current ? boxOf(el) : null;
    if (move) {
      el.getAnimations().forEach((a) => a.cancel());
      el.style.transform = "";
      delete el.dataset.pulled;
    }
    el.style.visibility = mode ? "" : "hidden";
    const base = boxOf(anchor.current);
    if (mode === "small") Object.assign(el.style, smallAt(corner.current, foot, base.left));
    else Object.assign(el.style, ON_PAGE);
    // Away from a course's page it takes no room, or the page would go on past its end.
    hold.current.style.height = "0px";
    if (mode === "page" && place) {
      const [at, within] = [boxOf(place.el), boxOf(place.within)];
      Object.assign(hold.current.style, { top: `${at.top - base.top}px`, left: `${at.left - base.left}px`, width: `${at.width}px`, height: `${Math.max(at.height, within.top + within.height - at.top)}px` });
      el.style.height = `${at.height}px`;
    }
    if (from) glide(el, from, boxOf(el));
    drawn.current = mode;
    // What else rests at the bottom right goes above it, and the page's last lines can be scrolled clear of it.
    const root = document.documentElement;
    if (mode === "small" && corner.current.x === "right" && corner.current.y === "bottom") root.style.setProperty("--wj-small-video", `${Math.round(el.offsetHeight) + 20}px`);
    else root.style.removeProperty("--wj-small-video");
  });
  useLayoutEffect(() => {
    if (mode === "small" && drawn.current !== "small") corner.current = HOME;
    if (mode === "small" && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    lay(true);
    if (!refocus.current) return;
    refocus.current = false;
    box.current?.querySelector<HTMLElement>("[data-shell]")?.focus({ preventScroll: true });
  }, [mode]);
  useLayoutEffect(() => lay(false), [place, wide, foot]);
  /** Goes up each time the window is let go after a move. */
  const [drops, setDrops] = useState(0);
  useLayoutEffect(() => {
    if (drops) lay(true);
  }, [drops]);
  useEffect(() => {
    const again = () => lay(false);
    const watch = new ResizeObserver(again);
    if (anchor.current) watch.observe(anchor.current);
    for (const el of place ? [place.el, place.within, place.within.parentElement] : []) if (el) watch.observe(el);
    window.addEventListener("resize", again);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", again);
    };
  }, [place]);
  useEffect(() => () => void document.documentElement.style.removeProperty("--wj-small-video"), []);
  // Floating over other apps by the browser's own window, it isn't in the corner too.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const changed = () => setFloating(!!document.pictureInPictureElement && el.contains(document.pictureInPictureElement));
    el.addEventListener("enterpictureinpicture", changed);
    el.addEventListener("leavepictureinpicture", changed);
    return () => {
      el.removeEventListener("enterpictureinpicture", changed);
      el.removeEventListener("leavepictureinpicture", changed);
    };
  }, []);

  // ---- pulled down with a thumb ----
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let pull: { x: number; y: number; on: boolean; from: Box; to: Box; dy: number; trail: { y: number; t: number }[] } | null = null;
    const back = () => {
      if (!pull?.on) return;
      const [seen, at] = [boxOf(el), pull.from];
      el.style.transform = el.style.zIndex = "";
      delete el.dataset.pulled;
      glide(el, seen, at);
    };
    const start = (e: TouchEvent) => {
      back();
      pull = null;
      const s = useWatch.getState();
      if (!s.now || s.small || !s.place || e.touches.length !== 1 || document.fullscreenElement) return;
      if ((e.target as Element).closest("[role=slider], [role=menu], [role=alert]") || el.querySelector("[role=menu]")) return;
      const [t] = e.touches;
      pull = { x: t.clientX, y: t.clientY, on: false, from: boxOf(el), to: boxOf(ghost.current!), dy: 0, trail: [{ y: t.clientY, t: e.timeStamp }] };
    };
    const move = (e: TouchEvent) => {
      if (!pull) return;
      if (e.touches.length !== 1) {
        back();
        pull = null;
        return;
      }
      const [t] = e.touches;
      const [dx, dy] = [t.clientX - pull.x, t.clientY - pull.y];
      if (!pull.on) {
        // Up, or sideways: the page's own scroll. So is one that has begun.
        if (!pullsDown(dx, dy) || !e.cancelable) {
          if (Math.hypot(dx, dy) > 3) pull = null;
          return;
        }
        e.preventDefault();
        if (dy < DRAG_STARTS) return;
        pull.on = true;
        el.style.zIndex = "45";
        el.dataset.pulled = "";
      }
      // Neither the page nor the browser's pull to refresh moves with it.
      if (e.cancelable) e.preventDefault();
      pull.dy = dy;
      pull.trail = [...pull.trail, { y: t.clientY, t: e.timeStamp }].slice(-5);
      el.style.transform = shownAs(pull.from, between(pull.from, pull.to, pulled(pull.from, pull.to, dy)));
    };
    const end = (e: TouchEvent) => {
      if (!pull) return;
      if (pull.on) {
        const [a, b] = [pull.trail[0], pull.trail[pull.trail.length - 1]];
        const speed = e.timeStamp - b.t < 80 ? (b.y - a.y) / Math.max(1, b.t - a.t) : 0;
        if (e.type === "touchend" && shrinks(pulled(pull.from, pull.to, pull.dy), pull.dy, speed)) useWatch.getState().shrink();
        else back();
      }
      pull = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, []);

  // ---- the lesson ----
  const last = useLastLessons()[shown?.course.slug ?? ""];
  const markWatched = useCareerStore((s) => s.markLessonWatched);
  const opened = useCareerStore((s) => s.openedLesson);
  const left = useCareerStore((s) => s.leftLesson);
  if (!shown) return null;
  const { course, lesson } = shown;
  const store = useWatch.getState;
  // Until it's bought, only its free lessons open.
  const lessons = lessonsOf(course).filter((l) => !course.locked || !!course.offer?.free.includes(l.id));
  const at = lessons.findIndex((l) => l.id === lesson.id);
  /** The lesson beside this one. One to read opens on the course's page, so there's none from the small window. */
  const beside = (l: CourseLesson | undefined) => (l && !(l.written && small) ? l : undefined);
  const [previous, next] = [beside(lessons[at - 1]), beside(lessons[at + 1])];
  const go = (l: CourseLesson) => {
    if (l.written) return place?.page.current.read(l);
    opened(course.slug, l.id);
    if (now) store().follow(l);
    else store().play(course, l, { path: shown.path });
  };
  const open = () => {
    refocus.current = true;
    if (!now) return;
    if (place?.course.slug !== course.slug) return router.push(`${learnHref(course)}${now.path ? "&path=1" : ""}`);
    store().grow();
    place.el.scrollIntoView({ block: "start" });
  };
  const shrink = () => {
    refocus.current = true;
    store().shrink();
  };
  const share = place?.page.current.share;

  return (
    <div ref={anchor} className="relative h-0">
      <div ref={hold} className="pointer-events-none absolute">
        <section
          ref={box}
          id={mode === "page" ? "lesson" : undefined}
          aria-label={mode === "small" ? `Small video window: ${lesson.id} ${lesson.title}` : `Lesson ${lesson.id}`}
          inert={floating && small}
          className={cn(SIZES, "group/watch pointer-events-auto relative z-[1] w-full origin-top-left", now && !small && cn("z-20 has-[[role=menu]]:z-[85] max-lg:portrait:sticky", UNDER_BAR), floating && small && "opacity-0")}
        >
          <LessonPlayer
            key={turn}
            course={course.slug}
            lesson={lesson}
            autoPlay={!!now}
            replay={now?.replay ?? 0}
            wide={wide}
            onWide={() => store().setWide(!wide)}
            onPrevious={previous && (() => go(previous))}
            onNext={next && (() => go(next))}
            next={next}
            onPlay={() => {
              opened(course.slug, lesson.id);
              store().play(course, lesson, { path: shown.path, start: shown.start });
            }}
            onPlaying={() => {
              store().began();
              place?.page.current.began();
            }}
            onEnded={(advance) => {
              markWatched(lessonKey(course, lesson));
              left(course.slug, lesson.id, 0);
              finishedLearning(course.slug, lesson.id);
              if (advance && next) go(next);
              // The learning path's next course follows only on the page, and only when the learner lets lessons follow on.
              else if (advance && !small && at === lessons.length - 1) store().setEnding(true);
            }}
            start={shown.start}
            place={placeIn(lesson, last)}
            onLeft={(second) => {
              left(course.slug, lesson.id, second);
              // Locked or in another app, the page may be stopped before its next save.
              if (document.hidden) void flushRemote();
            }}
            control={(c) => {
              player.control = c;
            }}
            onShare={share && !small ? () => share(lesson) : undefined}
            small={mode === "small"}
            onSmall={shrink}
            onStill={(to, stuck) => {
              player.still = stuck ? "paused" : to;
              setState({ still: to, stuck });
            }}
          >
            {mode === "small" && (
              <SmallControls
                still={state.still}
                stuck={state.stuck}
                onToggle={() => player.control?.toggle()}
                onOpen={open}
                onClose={() => store().close()}
                onMove={(dx, dy) => box.current && (box.current.style.transform = `translate(${dx}px, ${dy}px)`)}
                onDrop={(vx, vy) => {
                  if (!box.current) return;
                  corner.current = cornerFor(boxOf(box.current), { width: innerWidth, height: innerHeight }, vx, vy);
                  setDrops((n) => n + 1);
                }}
              />
            )}
          </LessonPlayer>
          {/* Where the video ends and the page goes under it: a pale video has the page's own colour (owner, 2026-12-29: "create a nice divider"). */}
          {mode === "page" && (
            <span aria-hidden data-testid="video-edge" className="pointer-events-none absolute inset-x-0 top-full group-data-[pulled]/watch:hidden lg:hidden">
              <span className="block h-[3px] bg-[image:var(--wj-gradient-brand)]" />
              <span className="block h-3 bg-gradient-to-b from-ink/20 to-transparent" />
            </span>
          )}
        </section>
      </div>
      {/* Where the small window will be, for the thumb to aim at. */}
      <div ref={ghost} aria-hidden className={cn(SIZES, "pointer-events-none invisible")} style={smallAt(HOME, foot, 0)} />
    </div>
  );
}
