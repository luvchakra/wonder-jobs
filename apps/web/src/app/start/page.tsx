import type { Metadata } from "next";
import { PRIVATE_PAGE } from "@/lib/robots";
import { MODULES, isLive } from "@/modules/registry";
import { ModulePick } from "@/wonderworks/shell/ModulePick";

export const metadata: Metadata = { title: "Get started", ...PRIVATE_PAGE };

/** A new account picks the module it's here for (owner, 2026-12-03); sign-up lands here. */
export default function StartPage() {
  const modules = MODULES.filter(isLive).map((m) => ({ id: m.id, label: m.label, hint: m.hint, icon: m.icon, accent: m.accent, find: m.routes.find }));
  return <ModulePick modules={modules} />;
}
