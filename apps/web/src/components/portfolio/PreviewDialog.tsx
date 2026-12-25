"use client";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { LEVEL, maySee, visibleTo, type PortfolioContent, type PortfolioDraft, type ViewerLevel } from "@/domain/portfolio/portfolio";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "@/components/common/Button";
import { Segmented, Select } from "@/components/common/Input";
import { StillDock } from "./Live";
import { PortfolioView } from "./PortfolioView";

type As = "public" | "network" | "connection";
const AS: { value: As; label: string }[] = [
  { value: "public", label: "Anyone" },
  { value: "network", label: "Network member" },
  { value: "connection", label: "My connection" },
];
export const FOR = { public: "anyone with the link", network: "network members", connections: "your connections" };

/**
 * The page before it goes out, as each kind of visitor would get it, at a phone's or a computer's width. It can
 * also be published from here: what's on screen is what goes live, and the server refuses any other page.
 */
export function PreviewDialog({ content, draft, photoSrc, imageBase, live, problem, busy, onPublish, onClose }: { content: PortfolioContent; draft: PortfolioDraft; photoSrc?: string; imageBase: string; /** Published already, and exactly this page. */ live: boolean; /** Why it can't be published yet. */ problem: string; busy: boolean; onPublish: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [as, setAs] = useState<As>(draft.openTo === "public" ? "public" : draft.openTo === "network" ? "network" : "connection");
  const [size, setSize] = useState<"computer" | "phone">("computer");
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const level: ViewerLevel = LEVEL[as];
  const opens = maySee(draft.openTo, level);
  return (
    <dialog ref={ref} aria-label="Preview of your portfolio" onCancel={(e) => (e.preventDefault(), onClose())} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-bg p-0 text-ink">
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-3 py-2 sm:px-5">
          <IconButton label="Close preview" onClick={onClose}>
            <X className="size-5" aria-hidden />
          </IconButton>
          <label className="flex min-w-0 flex-1 items-center gap-2 text-[14px] text-ink-2">
            <span className="shrink-0">As seen by</span>
            <Select value={as} onChange={(e) => setAs(e.target.value as As)} className="h-10 w-auto min-w-0">
              {AS.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </label>
          <Segmented value={size} onChange={setSize} label="Screen" size="sm" options={[{ value: "computer", label: "Computer" }, { value: "phone", label: "Phone" }]} className="hidden md:flex" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {opens ? (
            <div className={cn("min-h-full", size === "phone" && "md:mx-auto md:my-6 md:min-h-0 md:w-[390px] md:overflow-hidden md:rounded-[28px] md:shadow-lg md:ring-1 md:ring-line")}>
              <PortfolioView content={visibleTo(content, level)} photoSrc={photoSrc} imageBase={imageBase} ids="preview-" dock={<StillDock talk={content.talk !== false} />} />
            </div>
          ) : (
            <p className="mx-auto max-w-sm px-6 py-24 text-center text-[15px] text-ink-2">They can&apos;t open your page. You chose {FOR[draft.openTo]} under Sharing.</p>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <p className={cn("min-w-0 text-[13px]", problem ? "text-danger-600" : "text-ink-2")}>{problem || (live ? "This is your live page." : `Goes live for ${FOR[draft.openTo]} at /p/${draft.slug}`)}</p>
          {!live && (
            <Button onClick={onPublish} loading={busy} disabled={!!problem}>
              Publish
            </Button>
          )}
        </div>
      </div>
    </dialog>
  );
}
