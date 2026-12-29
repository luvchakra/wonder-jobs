"use client";
import { useEffect, useState } from "react";
import { cleanMenu, defaultMenu, type MenuConfig, type MenuId } from "@/domain/navigation/menus";

/** The platform's arranged menus, fetched once per page load (one request for all of them). */
let request: Promise<unknown> | null = null;
const platformMenus = () =>
  (request ??= fetch("/api/menus")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null));

/** A menu's order and hidden items as the platform set them; today's menu until it answers, or if it can't. */
export function useMenu<M extends MenuId>(menu: M): MenuConfig<M> {
  const [config, setConfig] = useState<MenuConfig<M>>(() => defaultMenu(menu));
  useEffect(() => {
    let alive = true;
    void platformMenus().then((all) => alive && setConfig(cleanMenu(menu, (all as Record<string, unknown> | null)?.[menu])));
    return () => {
      alive = false;
    };
  }, [menu]);
  return config;
}

/** One of the platform's on/off choices that come with the menus. Off until the platform has answered, so one that's off never flashes. */
function usePlatformSwitch(name: "feedbackButton" | "moduleRow"): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    void platformMenus().then((all) => alive && setOn((all as Record<string, unknown> | null)?.[name] === true));
    return () => {
      alive = false;
    };
  }, [name]);
  return on;
}

/** Whether the sidebar shows the Feedback / complaints button (Admin → Feedback). */
export const useFeedbackButton = () => usePlatformSwitch("feedbackButton");

/** Whether Find shows the job type bar on phones and tablets (Admin → Settings → App menus). */
export const useModuleRow = () => usePlatformSwitch("moduleRow");
