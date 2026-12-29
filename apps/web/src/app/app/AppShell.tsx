"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Sidebar } from "@/wonderworks/chrome/Sidebar";
import { TopBar } from "@/wonderworks/chrome/TopBar";
import { ModuleRow } from "@/wonderworks/chrome/ModuleRow";
import { MobileNav } from "@/wonderworks/chrome/MobileNav";
import { SectionTabs } from "@/wonderworks/chrome/SectionTabs";
import { Toaster } from "@/components/feedback/Toast";
import { StoreHydrator } from "@/store/StoreHydrator";
import { useHydration } from "@/store/hydration";
import { useCareerStore } from "@/store/career";
import { useAuthStore } from "@/store/auth";
import { PageLoading } from "@/components/common/States";
import { useHelperSaves } from "@/components/extension/useHelperSaves";
import { useScrollBars } from "@/wonderworks/chrome/useScrollBars";
import { isJobsPage } from "@/modules/jobs/manifest";
import { WatchHost } from "@/components/skillup/watch/WatchHost";
import { hasProfile } from "@/domain/career/hasProfile";

/**
 * Renders product pages once local state is hydrated. A signed-in account
 * that hasn't finished onboarding is taken there first when it opens a Jobs page, so Career DNA exists
 * before any run or match is shown. Other modules never show the CV step (owner, 2026-12-03).
 */
function Gate({ children }: { children: React.ReactNode }) {
  const hydrated = useHydration((s) => s.hydrated);
  useHelperSaves();
  // The same test onboarding uses to send an account straight back in: one that already has a profile (a headline
  // typed on Career Profile in another module, a résumé) is never sent there, or the two would hand it back and forth.
  const profiled = useCareerStore(hasProfile);
  const mode = useAuthStore((s) => s.mode);
  const router = useRouter();
  const pathname = usePathname();
  const needsOnboarding = hydrated && mode === "user" && !profiled && isJobsPage(pathname);
  useEffect(() => {
    if (needsOnboarding) router.replace(`/onboarding?next=${encodeURIComponent(pathname)}`);
  }, [needsOnboarding, router, pathname]);
  if (!hydrated || needsOnboarding) {
    return (
      <div className="p-6">
        <PageLoading />
      </div>
    );
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  // Phones: the bars slide away as the page scrolls down and come back as it scrolls up.
  useScrollBars();
  return (
    <StoreHydrator>
      {/* data-app-shell: the third UI paints its page wash here (globals.css). */}
      <div data-app-shell className="flex min-h-dvh flex-col bg-bg">
        <div className="flex min-w-0 flex-1">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            {/* The second UI's module row, on a module's Find page only (nothing in the first UI). */}
            <ModuleRow />
            {/* A course's video, on its page or in the small window; ahead of the page, as it is on the screen. */}
            <WatchHost />
            <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 lg:mx-0 px-4 pb-[calc(var(--wj-page-foot)+var(--wj-small-video,0px))] pt-5 transition-[padding-bottom] duration-200 ease-out motion-reduce:transition-none md:px-6 md:pb-10 lg:px-8">
              <Gate>
                <SectionTabs />
                {children}
              </Gate>
            </main>
          </div>
        </div>
      </div>
      <MobileNav />
      <Toaster />
    </StoreHydrator>
  );
}
