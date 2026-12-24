"use client";
import { useState, useSyncExternalStore } from "react";
import { ArrowUpRight, MessageSquare, Phone } from "lucide-react";
import { cn } from "@/lib/cn";
import { contactHref, contactLabel, countryOfZone, helpFor, HELPLINES, lineFacts, WORLDWIDE } from "@/domain/support/helplines";

const noop = () => () => undefined;
const zoneCountry = () => countryOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? "";
/** The country picked by hand, kept while the app is open so every therapist page agrees. Never stored or sent. */
let picked: string | undefined;

const ACTION = "inline-flex min-h-10 items-center gap-1.5 rounded-full bg-brand-50 px-3.5 text-[14px] font-semibold text-brand-700 hover:bg-brand-100";

/**
 * Who to call right now, wherever someone looks for a therapist: always open, never behind a tap. The country comes from
 * the device's time zone (where they are now, which decides the numbers that work), and they can change it. A country
 * we have no checked numbers for gets the worldwide directory. Nothing about it is recorded.
 */
export function UrgentHelp({ className }: { className?: string }) {
  const guess = useSyncExternalStore(noop, zoneCountry, () => "");
  const [choice, setChoice] = useState(picked);
  const code = choice ?? guess;
  const help = helpFor(code);
  return (
    <section aria-label="Urgent help" className={cn("rounded-[12px] border border-line bg-surface px-3.5 py-3", className)}>
      <h2 className="text-[14px] font-semibold text-ink">In crisis or thinking about suicide?</h2>
      {help ? (
        <ul className="mt-2 flex flex-col gap-2.5">
          {help.lines.map((l) => (
            <li key={l.name} className="flex flex-wrap items-center gap-2">
              {l.contacts.map((c) => (
                <a key={c.how} href={contactHref(c)} className={ACTION}>
                  {c.how === "call" ? <Phone className="size-4 shrink-0" aria-hidden /> : <MessageSquare className="size-4 shrink-0" aria-hidden />}
                  {contactLabel(c)}
                </a>
              ))}
              <span className="text-[13px] text-ink-2">
                {l.name}. {lineFacts(l)}.
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <a href={WORLDWIDE.url} target="_blank" rel="noopener noreferrer" className={ACTION}>
            Find a helpline
            <ArrowUpRight className="size-4 shrink-0" aria-hidden />
          </a>
          <span className="text-[13px] text-ink-2">Helplines in over 175 countries, on {WORLDWIDE.name}.</span>
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-[13px] text-ink-2">{help ? `Life in danger now? Call ${help.emergency}.` : "Life in danger now? Call your local emergency number."}</p>
        <select
          aria-label="Country you're in"
          value={code}
          onChange={(e) => setChoice((picked = e.target.value))}
          className="-ml-1 min-h-10 max-w-full rounded-[8px] bg-transparent px-1 text-[13px] text-ink-3 hover:text-ink"
        >
          {HELPLINES.map((h) => (
            <option key={h.code} value={h.code}>
              {h.country}
            </option>
          ))}
          <option value="">Another country</option>
        </select>
      </div>
    </section>
  );
}
