"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { X } from "lucide-react";
import { LEVEL, maySee, visibleTo, type PortfolioContent, type PortfolioDraft, type PreviewAround, type ViewerLevel } from "@/domain/portfolio/portfolio";
import { waysFor, type Ways } from "@/domain/portfolio/ways";
import type { Talk } from "@/server/portfolio/talk";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "@/components/common/Button";
import { Segmented, Select } from "@/components/common/Input";
import { Toaster } from "@/components/feedback/Toast";
import { followInside } from "./follow";
import { Comments, Dock, LivePortfolio } from "./Live";
import { PortfolioView, type PortfolioLinks } from "./PortfolioView";

type As = "public" | "network" | "connection";
const AS: { value: As; label: string }[] = [
  { value: "public", label: "Anyone" },
  { value: "network", label: "Network member" },
  { value: "connection", label: "My connection" },
];
export const asOf = (openTo: PortfolioDraft["openTo"]): As => (openTo === "connections" ? "connection" : openTo);
/** Where the page leads one kind of visitor, as the live page works it out for a real one. */
export function leadsFor(content: PortfolioContent, as: As, around: PreviewAround): { ways: Ways; links: PortfolioLinks } {
  const signedIn = as !== "public";
  const topics = signedIn ? around.topics.member : around.topics.anyone;
  const networkId = content.connect ? (as === "connection" ? around.networkId?.connections : around.networkId?.others) : undefined;
  return { ways: waysFor(visibleTo(content, LEVEL[as]), { level: LEVEL[as], signedIn, networkId, messages: "/app/network/messages", topics }), links: { courses: around.courses, topics: signedIn ? topics : [] } };
}
const IDS = "preview-";
const QUIET: Talk = { likes: 0, liked: false, comments: [] };
export const FOR = { public: "anyone with the link", network: "network members", connections: "your connections" };

/**
 * The page before it goes out, as each kind of visitor would get it, at a phone's or a computer's width. Everything on
 * it works: its menu, its links (in a new tab), the downloads, and likes and comments, which are only tried out here. It can
 * also be published from here: what's on screen is what goes live, and the server refuses any other page.
 */
export function PreviewDialog({ content, draft, photoSrc, imageBase, around, live, problem, busy, onPublish, onClose }: { content: PortfolioContent; draft: PortfolioDraft; photoSrc?: string; imageBase: string; around: PreviewAround; /** Published already, and exactly this page. */ live: boolean; /** Why it can't be published yet. */ problem: string; busy: boolean; onPublish: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [as, setAs] = useState<As>(asOf(draft.openTo));
  const [size, setSize] = useState<"computer" | "phone">("computer");
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const level: ViewerLevel = LEVEL[as];
  const opens = maySee(draft.openTo, level);
  const box = useRef<HTMLDivElement>(null);
  const seen = useMemo(() => visibleTo(content, level), [content, level]);
  const leads = useMemo(() => leadsFor(content, as, around), [content, as, around]);
  const talking = content.talk !== false;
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
        <div ref={box} role="region" aria-label="The page as they see it" tabIndex={0} onClickCapture={(e) => followInside(e, box.current, IDS)} style={{ "--view": "100cqh" } as CSSProperties} className="min-h-0 flex-1 overflow-y-auto [container-type:size]">
          {opens ? (
            <div className={cn("min-h-full", size === "phone" && "md:mx-auto md:my-6 md:min-h-0 md:w-[390px] md:overflow-clip md:rounded-[28px] md:shadow-lg md:ring-1 md:ring-line")}>
              <LivePortfolio key={as} slug={draft.slug} talk={QUIET} signedIn open={talking} practice>
                <PortfolioView content={seen} photoSrc={photoSrc} imageBase={imageBase} ids={IDS} {...leads} talk={talking ? <Comments as={content.name} mine={false} /> : undefined} dock={<Dock name={content.name} headline={content.headline} content={seen} photoSrc={photoSrc} imageBase={imageBase} forAll={live && draft.openTo === "public"} unshared={live ? undefined : "Publish it first, then you can share the link."} />} />
              </LivePortfolio>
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
      <Toaster />
    </dialog>
  );
}
