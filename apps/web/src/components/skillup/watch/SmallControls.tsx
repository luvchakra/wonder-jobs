"use client";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Maximize, Pause, Play, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Still } from "./store";

const HIDE_AFTER = 3000;
/** Moved this far, a press is a drag. */
const SLOP = 8;

function Press({ label, onClick, className, children }: { label: string; onClick: () => void; className: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("absolute grid place-items-center rounded-full bg-black/55 text-white outline-none hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white", className)}>
      {children}
    </button>
  );
}

/**
 * Over the small window, as on YouTube: a tap shows pause on the left and close on the right, with the way back to the
 * course in the middle (owner, 2026-12-29: "it shows a full screen option at the center"). A drag moves the window.
 */
export function SmallControls({ still, stuck, onToggle, onOpen, onClose, onMove, onDrop }: { still: Still; /** It couldn't load: the controls stay. */ stuck: boolean; onToggle: () => void; onOpen: () => void; onClose: () => void; onMove: (dx: number, dy: number) => void; /** Let go, at this speed in pixels a millisecond. */ onDrop: (vx: number, vy: number) => void }) {
  const [awake, setAwake] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const press = useRef<{ id: number; x: number; y: number; moved: boolean; trail: { x: number; y: number; t: number }[] }>(undefined);
  /** The click that follows a drag isn't a press. */
  const dragged = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const wake = () => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwake(false), HIDE_AFTER);
  };
  const shown = awake || stuck || still !== "playing";
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || press.current) return;
    dragged.current = false;
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, trail: [] };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") wake();
    const p = press.current;
    if (p?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    if (!p.moved) {
      if (Math.hypot(dx, dy) < SLOP) return;
      p.moved = true;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    p.trail = [...p.trail, { x: e.clientX, y: e.clientY, t: e.timeStamp }].slice(-5);
    onMove(dx, dy);
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (p?.id !== e.pointerId) return;
    press.current = undefined;
    if (p.moved) {
      const [a, b] = [p.trail[0], p.trail[p.trail.length - 1]];
      const ms = Math.max(1, b.t - a.t);
      // Held still before letting go, it wasn't thrown.
      const thrown = e.type === "pointerup" && e.timeStamp - b.t < 80;
      return onDrop(thrown ? (b.x - a.x) / ms : 0, thrown ? (b.y - a.y) / ms : 0);
    }
    if (e.type !== "pointerup" || e.pointerType === "mouse" || (e.target as HTMLElement).closest("button")) return;
    if (!awake) return wake();
    clearTimeout(timer.current);
    setAwake(false);
  };
  const button = cn("transition-opacity duration-150 motion-reduce:transition-none", shown ? "opacity-100" : "pointer-events-none opacity-0 group-has-[:focus-visible]/small:opacity-100");
  const label = still === "over" ? "Watch again" : still === "paused" ? "Play" : "Pause";
  const Icon = still === "over" ? RotateCcw : still === "paused" ? Play : Pause;
  return (
    <div
      data-testid="small-window"
      className="group/small absolute inset-0 z-10 cursor-grab touch-none select-none active:cursor-grabbing"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={(e) => e.pointerType === "mouse" && !press.current && setAwake(false)}
      onFocusCapture={wake}
      onContextMenu={(e) => e.preventDefault()}
      onClickCapture={(e) => {
        if (!dragged.current) return;
        dragged.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <span aria-hidden className={cn("absolute inset-0 bg-black/35", button, "pointer-events-none")} />
      <Press label={label} onClick={() => (wake(), onToggle())} className={cn("left-0.5 top-0.5 size-11 [&_svg]:size-5", button)}>
        <Icon fill={still === "over" ? "none" : "currentColor"} aria-hidden />
      </Press>
      <Press label="Open the course" onClick={onOpen} className={cn("left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 [&_svg]:size-6", button)}>
        <Maximize aria-hidden />
      </Press>
      <Press label="Close the video" onClick={onClose} className={cn("right-0.5 top-0.5 size-11 [&_svg]:size-5", button)}>
        <X aria-hidden />
      </Press>
    </div>
  );
}
