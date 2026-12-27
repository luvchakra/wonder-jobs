import type { ReactNode } from "react";
import { Check, FileText, GraduationCap, PanelsTopLeft, ShieldCheck, Users, Megaphone, type LucideIcon } from "lucide-react";
import { MODULES } from "@/modules/registry";
import { ModuleIconTile } from "@/wonderworks/brand/tiles";

/**
 * The Features page's list: what a member can do with each part, in plain words (owner, 2026-12-27: compact, not
 * technical, not pitchy). A module's name and icon come from the module itself (modules/registry.ts), so they can't drift
 * from the app; the points are what its help says it does today. A live module without points here fails Features.test.ts.
 */
type Part = { title: string; does: string[] };

export const KIND_POINTS: Record<string, string[]> = {
  jobs: ["Search full-time and part-time jobs from many sites at once, with the source on every one", "See why a job suits you, and what might not", "On a computer, the browser helper fills in the employer's form; you check it and send it", "Set up a regular search and hear when something good turns up"],
  internships: ["See the stipend, length and start date when the company gives them", "Apply in one tap to internships posted here", "Keep an eye on deadlines and offers waiting for your answer"],
  teaching: ["Search by subject, grade and board", "Apply in one tap with your subjects and qualifications", "Pick a time when a school asks for a demo class"],
  services: ["Find someone for work at home, or for a project done online", "Ask for a quote, then book", "Read reviews from people whose job was done"],
  therapists: ["Search by language, what you'd like help with, and fee", "Meet near you or online", "We keep no medical records and don't check licences, so please ask the counsellor"],
  cofounders: ["Say what you're building and who you're looking for", "Stay anonymous until you both want to connect", "Block or report anyone, any time"],
  events: ["Find meetups, workshops and conferences", "Take a seat, or join the waitlist when it's full", "Post your own free event with a time, a place and seats"],
  marketplace: ["List something with photos and a price", "Chat, make an offer and agree to meet", "Your phone number stays private until you share it"],
  scholarships: ["See the award, who it's for and when it closes", "Find student projects and hackathons too", "Applying is always free; never pay a fee"],
};

const SHARED: (Part & { icon: LucideIcon })[] = [
  { icon: GraduationCap, title: "Courses", does: ["Learn AI, data, cloud, cybersecurity, English for work, business and more, free", "Try quizzes, then earn a certificate of completion in most courses", "Plan your own learning path and watch on any device"] },
  { icon: Users, title: "Network and communities", does: ["Connect with people and message them once you're connected", "Join a community or start one, and choose who can join", "You decide who can find you and what they see"] },
  { icon: PanelsTopLeft, title: "Portfolio page", does: ["Put your work, projects and finished courses on one link", "Choose from 18 designs", "Nothing is public until you publish it"] },
  { icon: FileText, title: "Résumés and interviews", does: ["Upload your résumé once instead of typing it all again", "Make a résumé for each job from your own facts, as PDF or Word", "See the skills to build next, and practise with a mock interview"] },
];

const MORE: (Part & { icon: LucideIcon })[] = [
  { icon: Megaphone, title: "Post something yourself", does: ["Companies and schools can post jobs and internships and review who applied", "Offer your services or your events from the same account", "Open or close what you posted whenever you like"] },
  { icon: ShieldCheck, title: "You stay in charge", does: ["Choose what is done for you and what asks you first", "Nothing is sent to an employer unless you send it or switch that on", "Download or delete your data yourself, any time"] },
];

const live = MODULES.filter((m) => m.status === "live");

function PartCard({ id, tile, title, does }: Part & { id?: string; tile: ReactNode }) {
  return (
    <li id={id} className="scroll-mt-24 rounded-[20px] border border-line bg-surface-2 p-5">
      <div className="flex items-center gap-3">
        {tile}
        <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
      </div>
      <ul className="mt-3 space-y-1.5">
        {does.map((t) => (
          <li key={t} className="flex items-start gap-2.5 text-[14px] leading-relaxed text-ink-2">
            <Check className="mt-1 size-4 shrink-0 text-brand-600" aria-hidden /> {t}
          </li>
        ))}
      </ul>
    </li>
  );
}

const iconTile = (I: LucideIcon) => (
  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600">
    <I className="size-6" strokeWidth={1.75} aria-hidden />
  </span>
);

/** Each module keeps its `#kind-<id>`: shared listings link to it. */
export function FeatureList() {
  return (
    <ul className="mx-auto grid max-w-7xl grid-cols-1 gap-3 px-4 pb-14 sm:px-6 md:grid-cols-2 md:gap-4 md:pb-20 lg:grid-cols-3">
      {SHARED.map((p) => (
        <PartCard key={p.title} title={p.title} does={p.does} tile={iconTile(p.icon)} />
      ))}
      {live.map((m) => (
        <PartCard key={m.id} id={`kind-${m.id}`} title={m.label} does={KIND_POINTS[m.id] ?? []} tile={<ModuleIconTile m={m} />} />
      ))}
      {MORE.map((p) => (
        <PartCard key={p.title} title={p.title} does={p.does} tile={iconTile(p.icon)} />
      ))}
    </ul>
  );
}
