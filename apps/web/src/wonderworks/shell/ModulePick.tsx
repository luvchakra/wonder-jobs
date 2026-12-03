"use client";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import type { ModuleId, ModuleManifest } from "@/wonderworks/manifest";
import { ModuleIconTile } from "@/wonderworks/brand/tiles";
import { HeroScene } from "@/components/landing/HeroScene";
import { WonderLogo } from "@/components/brand/WonderLogo";
import { StoreHydrator } from "@/store/StoreHydrator";
import { useHydration } from "@/store/hydration";
import { useUIStore } from "@/store/ui";

/** What the pick shows of a module: its name, one line, its tile and where its Find is. */
export type PickModule = Pick<ModuleManifest, "id" | "label" | "hint" | "icon" | "accent"> & { find: string };

/**
 * A new account's first screen (owner, 2026-12-03): which module it's here for. Picking one makes it the module in
 * use and opens its Find; Jobs then asks for a CV, other modules don't. The modules come from the composition root.
 */
export function ModulePick({ modules }: { modules: PickModule[] }) {
  return (
    <StoreHydrator>
      <Pick modules={modules} />
    </StoreHydrator>
  );
}

function Pick({ modules }: { modules: PickModule[] }) {
  const router = useRouter();
  const hydrated = useHydration((s) => s.hydrated);
  const setActive = useUIStore((s) => s.setActiveModule);
  const pick = (m: PickModule) => {
    setActive(m.id as ModuleId);
    router.replace(m.find);
  };
  return (
    <div className="relative min-h-dvh overflow-hidden bg-ink text-white">
      <HeroScene variant="dusk" className="absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/30 to-ink/95" />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-8 pt-10 md:max-w-lg md:justify-center">
        <WonderLogo href={null} tone="dark" size={34} />
        <h1 className="mt-12 text-[34px] font-semibold leading-tight tracking-tight md:mt-14">What are you here for?</h1>
        <p className="mt-3 text-[15px] text-white/70">Pick one to start. You can switch any time from the menu at the top.</p>
        <ul className="mt-6 space-y-2">
          {modules.map((m) => (
            <li key={m.id}>
              <button type="button" disabled={!hydrated} onClick={() => pick(m)} className="flex w-full items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3 text-left backdrop-blur transition-colors hover:bg-white/15 disabled:opacity-60">
                <ModuleIconTile m={m} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold">{m.label}</span>
                  {m.hint && <span className="block text-[13px] text-white/60">{m.hint}</span>}
                </span>
                <ChevronRight className="size-4 text-white/50" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
