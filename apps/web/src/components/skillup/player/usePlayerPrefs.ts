"use client";
import { useCallback, useState } from "react";
import { DEFAULT_PREFS, parsePrefs, type PlayerPrefs } from "@/domain/skills/player";

const KEY = "wj.lesson-player";

/** Volume, speed, captions and autoplay, remembered on this device only. */
export function usePlayerPrefs(): [PlayerPrefs, (change: Partial<PlayerPrefs>) => void] {
  const [prefs, setPrefs] = useState<PlayerPrefs>(() => {
    try {
      return parsePrefs(localStorage.getItem(KEY));
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const change = useCallback((c: Partial<PlayerPrefs>) => {
    setPrefs((p) => {
      const next = { ...p, ...c };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // Storage is off: the choice lasts until the page closes.
      }
      return next;
    });
  }, []);
  return [prefs, change];
}
