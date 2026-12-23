import type { ReactNode } from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";
import { WonderSearching } from "@/components/brand/WonderSearching";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("wj-skeleton h-4 w-full", className)} aria-hidden />;
}

export function EmptyState({ icon, title, body, action, className, page }: { icon?: ReactNode; title: string; body?: string; action?: { label: string; href?: string; onClick?: () => void }; className?: string; /** It is the whole page, so its title is the page's heading. */ page?: boolean }) {
  const Heading = page ? "h1" : "h2";
  return (
    <div className={cn("wj-empty flex flex-col items-center justify-center rounded-[20px] border border-dashed border-line-strong bg-gradient-to-b from-surface/70 to-transparent px-6 py-12 text-center", className)}>
      <div className="wj-empty-icon mb-4 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600 ring-8 ring-brand-50/50">{icon ?? <Inbox className="size-5" aria-hidden />}</div>
      <Heading className="text-base font-semibold text-ink">{title}</Heading>
      {body && <p className="mt-1 max-w-sm text-sm text-ink-3">{body}</p>}
      {action && (
        <Button className="wj-empty-action mt-5" size="sm" href={action.href} onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({ title, body, actions, className, page }: { title: string; body?: string; actions?: { label: string; onClick?: () => void; href?: string; variant?: "primary" | "outline" | "ghost" }[]; className?: string; /** It is the whole page, so its title is the page's heading. */ page?: boolean }) {
  const Heading = page ? "h1" : "h3";
  return (
    <div role="alert" className={cn("rounded-[20px] border border-danger-600/20 bg-danger-100/50 p-5", className)}>
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <Heading className="text-sm font-semibold text-ink">{title}</Heading>
          {body && <p className="mt-1 text-sm text-ink-2">{body}</p>}
          {actions?.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {actions.map((a) => (
                <Button key={a.label} size="sm" variant={a.variant ?? "outline"} onClick={a.onClick} href={a.href}>
                  {a.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * Any page still loading, in every module: the WonderWorks mark at work (wings opening, star twinkling — the same as
 * the searching banner, owner 2026-11-01), centred where the page will appear. `rows` is kept for callers; the height
 * it implies keeps the page from jumping when the content arrives.
 */
export function PageLoading({ rows = 4, label = "Loading…" }: { rows?: number; label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 text-center" style={{ minHeight: `${Math.min(8 + rows * 6, 32)}rem` }} role="status" aria-busy="true" aria-label={label}>
      <div className="wj-ui1-only flex flex-col items-center gap-3">
        <WonderSearching size={56} />
        <p className="text-[13px] font-medium text-ink-3">{label}</p>
      </div>
      {/* The second UI (domain/platform/ui.ts): grey blocks in the page's shape, no spinner. Chosen in CSS, so it is
          right before the page hydrates. */}
      <div aria-hidden className="wj-ui2-only w-full flex-col gap-3 self-start text-left">
        <div className="wj-skeleton h-5 w-2/5" />
        {Array.from({ length: Math.max(2, Math.min(rows, 4)) }, (_, i) => (
          <div key={i} className="flex gap-3 rounded-[12px] border border-line p-4">
            <div className="wj-skeleton size-10 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="wj-skeleton h-3.5 w-3/5" />
              <div className="wj-skeleton h-3 w-2/5" />
              <div className="wj-skeleton h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
