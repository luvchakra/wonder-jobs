"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Captions, Check, ChevronLeft, ChevronRight, Gauge, ListVideo, Lock, Moon, PictureInPicture2, Repeat } from "lucide-react";
import { CAPTION_SIZES, SLEEP_MINUTES, SPEEDS, speedLabel, type PlayerPrefs } from "@/domain/skills/player";
import { cn } from "@/lib/cn";

/** Minutes, the end of this lesson, or off. */
export type Sleep = number | "end" | null;
type View = "main" | "speed" | "captions" | "sleep";
const sleepLabel = (s: Sleep) => (s === null ? "Off" : s === "end" ? "End of lesson" : `${s} minutes`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function Row({ icon, label, value, onClick, role = "menuitem", checked, more }: { icon?: ReactNode; label: string; value?: string; onClick: () => void; role?: "menuitem" | "menuitemradio" | "menuitemcheckbox"; checked?: boolean; more?: boolean }) {
  return (
    <button type="button" role={role} aria-checked={role === "menuitem" ? undefined : !!checked} onClick={onClick} className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-[14px] text-white outline-none hover:bg-white/10 focus-visible:bg-white/15">
      <span className="flex size-5 shrink-0 items-center justify-center [&>svg]:size-5" aria-hidden>
        {role === "menuitemradio" ? checked && <Check /> : icon}
      </span>
      <span className="flex-1">{label}</span>
      {role === "menuitemcheckbox" && <Switch on={!!checked} />}
      {value && <span className="text-white/70">{value}</span>}
      {more && <ChevronRight className="size-4 text-white/70" aria-hidden />}
    </button>
  );
}
export function Switch({ on }: { on: boolean }) {
  return (
    <span className={cn("relative h-4 w-8 shrink-0 rounded-full transition-colors", on ? "bg-brand-500" : "bg-white/40")} aria-hidden>
      <span className={cn("absolute left-0.5 top-0.5 size-3 rounded-full bg-white transition-transform", on && "translate-x-4")} />
    </span>
  );
}

/** The gear: a panel over the video, or a sheet from the bottom of a phone held upright. */
export function SettingsMenu({
  prefs,
  onPrefs,
  hasCaptions,
  loop,
  onLoop,
  sleep,
  onSleep,
  onMini,
  onLock,
  tall,
  onClose,
}: {
  prefs: PlayerPrefs;
  onPrefs: (c: Partial<PlayerPrefs>) => void;
  hasCaptions: boolean;
  loop: boolean;
  onLoop: () => void;
  sleep: Sleep;
  onSleep: (s: Sleep) => void;
  /** The browser's own picture in picture. Absent where the browser can't. */
  onMini?: () => void;
  onLock?: () => void;
  /** On touch the panel may cover the controls under it, so every row fits a phone held sideways. */
  tall: boolean;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>("main");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The choice in use, so it's in sight in a long list; otherwise the first row.
    const row = panel.current?.querySelector<HTMLElement>("[role=menuitemradio][aria-checked=true]") ?? panel.current?.querySelector<HTMLElement>("button");
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }, [view]);
  const then = (f: () => void) => () => {
    f();
    onClose();
  };
  const titles = { speed: "Playback speed", captions: "Captions", sleep: "Sleep timer" };
  return (
    <>
      <div className="pointer-events-auto fixed inset-0 z-[80] max-sm:bg-black/40 sm:absolute" onClick={onClose} />
      <div
        ref={panel}
        role="menu"
        aria-label={view === "main" ? "Player settings" : titles[view]}
        className={cn("wj-scrollbar-none pointer-events-auto fixed inset-x-2 bottom-2 z-[81] max-h-[70dvh] overflow-y-auto overscroll-contain rounded-[16px] bg-[#1c1c1f]/95 py-2 backdrop-blur sm:absolute sm:inset-x-auto sm:right-3 sm:w-72", tall ? "sm:bottom-2 sm:max-h-[calc(100%-1rem)]" : "sm:bottom-16 sm:max-h-[calc(100%-5rem)]")}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          const rows = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
          const i = rows.indexOf(document.activeElement as HTMLElement);
          rows[(i + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]?.focus();
        }}
      >
        {view !== "main" && (
          <button type="button" role="menuitem" aria-label={`Back from ${titles[view]}`} onClick={() => setView("main")} className="mb-1 flex min-h-[44px] w-full items-center gap-3 border-b border-white/15 px-4 text-left text-[14px] font-semibold text-white outline-none hover:bg-white/10 focus-visible:bg-white/15">
            <ChevronLeft className="size-5" aria-hidden />
            {titles[view]}
          </button>
        )}
        {view === "main" && (
          <>
            <Row icon={<Gauge />} label="Playback speed" value={speedLabel(prefs.speed)} more onClick={() => setView("speed")} />
            {hasCaptions && <Row icon={<Captions />} label="Captions" value={prefs.captions ? cap(prefs.captionSize) : "Off"} more onClick={() => setView("captions")} />}
            <Row icon={<Moon />} label="Sleep timer" value={sleepLabel(sleep)} more onClick={() => setView("sleep")} />
            <Row icon={<ListVideo />} label="Autoplay next lesson" role="menuitemcheckbox" checked={prefs.autoplay} onClick={() => onPrefs({ autoplay: !prefs.autoplay })} />
            <Row icon={<Repeat />} label="Loop lesson" role="menuitemcheckbox" checked={loop} onClick={onLoop} />
            {onMini && <Row icon={<PictureInPicture2 />} label="Float over other apps" onClick={then(onMini)} />}
            {onLock && <Row icon={<Lock />} label="Lock screen" onClick={then(onLock)} />}
          </>
        )}
        {view === "speed" && SPEEDS.map((s) => <Row key={s} label={speedLabel(s)} role="menuitemradio" checked={prefs.speed === s} onClick={then(() => onPrefs({ speed: s }))} />)}
        {view === "captions" && (
          <>
            <Row label="Off" role="menuitemradio" checked={!prefs.captions} onClick={then(() => onPrefs({ captions: false }))} />
            {CAPTION_SIZES.map((s) => (
              <Row key={s} label={`English, ${s} text`} role="menuitemradio" checked={prefs.captions && prefs.captionSize === s} onClick={then(() => onPrefs({ captions: true, captionSize: s }))} />
            ))}
          </>
        )}
        {view === "sleep" && ([null, ...SLEEP_MINUTES, "end"] as Sleep[]).map((s) => <Row key={String(s)} label={sleepLabel(s)} role="menuitemradio" checked={sleep === s} onClick={then(() => onSleep(s))} />)}
      </div>
    </>
  );
}
