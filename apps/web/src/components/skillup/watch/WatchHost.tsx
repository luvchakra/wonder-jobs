"use client";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useWatch } from "./store";

// Loaded only once a course's video is on the screen.
const Watch = dynamic(() => import("./Watch").then((m) => m.Watch), { ssr: false });

/** A test covers the whole screen, the small window too: nothing may play where it can't be stopped. */
const IN_TEST = /^\/app\/skill-up\/courses\/[^/]+\/test(\/|$)/;

/**
 * The app's one course player (owner, 2026-12-29: "I can go through any section of the app while the video is playing at
 * the bottom right"). It lives in the app's shell, not on the course's page, so moving between pages never touches it.
 */
export function WatchHost() {
  const on = useWatch((s) => !!s.now || !!s.place);
  const lost = useWatch((s) => !!s.now && !s.small && !s.place);
  const pathname = usePathname();
  useEffect(() => {
    if (IN_TEST.test(pathname) && useWatch.getState().now) useWatch.getState().close();
  }, [pathname]);
  // Started for a page that never came: it's still in sight, and can be closed.
  useEffect(() => {
    if (!lost) return;
    const t = setTimeout(() => useWatch.getState().shrink(), 3000);
    return () => clearTimeout(t);
  }, [lost]);
  // Out of the app (signed out, Help, Admin): it ends with it.
  useEffect(() => () => useWatch.getState().close(), []);
  return on ? <Watch /> : null;
}
