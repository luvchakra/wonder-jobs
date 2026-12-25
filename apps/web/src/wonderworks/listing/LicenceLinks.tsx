import { cn } from "@/lib/cn";

export type LicenceLink = { label: string; href: string };

/** The licences and notices an open-data credit must come with, each a full-height link so it is easy to tap. */
export function LicenceLinks({ links, className }: { links: LicenceLink[]; className?: string }) {
  return (
    <p className={cn("mt-1 flex flex-wrap items-center gap-x-4 text-[12px] text-ink-4", className)}>
      <span>Licences:</span>
      {links.map((x) => (
        <a key={x.href} href={x.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center underline">
          {x.label}
        </a>
      ))}
    </p>
  );
}
