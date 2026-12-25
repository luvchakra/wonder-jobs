"use client";
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PREFS, parsePrefs, type PlayerPrefs } from "@/domain/skills/player";

const KEY = "wj.lesson-player";
const saved = (otherwise: PlayerPrefs): PlayerPrefs => {
  try {
    return parsePrefs(localStorage.getItem(KEY));
  } catch {
    return otherwise;
  }
};

/** Volume, mute, speed, captions and autoplay, remembered on this device only. */
export function usePlayerPrefs(): [PlayerPrefs, (change: Partial<PlayerPrefs>) => void] {
  const [prefs, setPrefs] = useState<PlayerPrefs>(() => saved(DEFAULT_PREFS));
  const change = useCallback((c: Partial<PlayerPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...c };
      try {
        // Only what changed is written over what's saved, so a course open in another tab can't bring an old mute back.
        localStorage.setItem(KEY, JSON.stringify({ ...saved(p), ...c }));
      } catch {
        // Storage is off: the choice lasts until the page closes.
      }
      return next;
    });
  }, []);
  // Muted or unmuted in another tab: it's the same choice here.
  useEffect(() => {
    const heard = (e: StorageEvent) => {
      if (e.key !== KEY) return;
      const { volume, muted } = parsePrefs(e.newValue);
      setPrefs((p) => ({ ...p, volume, muted }));
    };
    addEventListener("storage", heard);
    return () => removeEventListener("storage", heard);
  }, []);
  return [prefs, change];
}
