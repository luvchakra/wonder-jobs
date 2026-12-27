import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Award, BookOpenCheck, Briefcase, CalendarDays, Check, FileText, Handshake, HeartPulse, ListChecks, MessagesSquare, Mic, PanelsTopLeft, Store, Target, Users, Wrench, type LucideIcon } from "lucide-react";
import { thumbnailOf } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";
import { ScrollReveal } from "@/components/common/ScrollReveal";

/**
 * The home page's sections (owner, 2026-12-26: "include all the features you are mentioning in the email"; 2026-12-27:
 * "compact … Don't make it too technical. Don't make it very pitchy … Tell how the features or the application is valuable
 * for the end customer"): learn, meet people, find work or study, and everyday help. Each line says what a member gets out
 * of it, and only what the app does today. The cards are plain text on purpose; the detail is on /features (Features.tsx).
 */
type Item = { icon: LucideIcon; t: string; s: string };

const TOPICS = ["AI", "AI governance", "Python", "SQL", "Data", "Cloud", "Cybersecurity", "Software development", "Design", "Spreadsheets", "English for work", "Communication", "Interview skills", "Business", "Product", "Marketing", "Finance", "Leadership"];
const LEARN = [
  "Short lessons you can watch, or just listen to with your phone locked.",
  "Most courses end with a certificate of completion you can share. It isn't an industry qualification.",
  "Stop any time and carry on from the same place on another device.",
];
/** A few courses' own covers: one for each kind of learner. */
const COVERS = ["generative-ai-basics", "python-for-data-analysis-season-1", "english-for-work", "cybersecurity-basics", "leadership-skills", "digital-marketing-basics"];

export function LearnSection() {
  return (
    <section id="learn" className="scroll-mt-16 bg-white py-12 md:py-20" aria-labelledby="learn-title">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-8 px-4 sm:px-6 lg:grid-cols-2 lg:gap-12">
        <ScrollReveal>
          <h2 id="learn-title" className="text-h2 font-semibold text-ink">
            Learn something <span className="wj-gradient-text">useful, for free.</span>
          </h2>
          <ul className="mt-5 space-y-2.5">
            {LEARN.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-ink-2">
                <Check className="mt-1 size-4 shrink-0 text-brand-600" aria-hidden /> {t}
              </li>
            ))}
          </ul>
          <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Course subjects">
            {TOPICS.map((t) => (
              <li key={t} className="rounded-full border border-line bg-surface-2 px-2.5 py-1 text-[12.5px] text-ink-2">
                {t}
              </li>
            ))}
          </ul>
          <Link href="/courses" className="mt-5 inline-flex min-h-10 items-center gap-1 text-[15px] font-semibold text-brand-600 hover:underline">
            See the courses <ArrowRight className="size-4" aria-hidden />
          </Link>
        </ScrollReveal>
        <ScrollReveal delay={120}>
          {/* The covers' words are the courses' names; the subjects beside them say the same to a screen reader. */}
          <ul className="grid grid-cols-2 gap-3 sm:gap-4" aria-hidden>
            {COVERS.map((slug) => (
              <li key={slug} className="overflow-hidden rounded-[16px] border border-line shadow-sm">
                <Image src={thumbnailOf(slug)!} width={640} height={360} alt="" className="aspect-video h-auto w-full object-cover" sizes="(min-width: 1024px) 300px, 50vw" />
              </li>
            ))}
          </ul>
        </ScrollReveal>
      </div>
    </section>
  );
}

const PEOPLE: Item[] = [
  { icon: Users, t: "Your network", s: "Connect with people who do or study what you do, and message each other. You choose what they see." },
  { icon: MessagesSquare, t: "Communities", s: "Ask, share and discuss with people who care about the same subject. Join one or start your own." },
  { icon: CalendarDays, t: "Events", s: "Find something to go to, or post a free event of your own and see who's coming." },
  { icon: Handshake, t: "Co-founders", s: "Find someone to build your idea with. Your name stays hidden until you both say yes." },
];

const CAREER: Item[] = [
  { icon: Briefcase, t: "Jobs and internships", s: "See why each one suits you and where it was posted, so you spend time on the right ones." },
  { icon: BookOpenCheck, t: "Teaching jobs", s: "Look for openings by subject, grade and board." },
  { icon: Target, t: "Skills to build", s: "Know which skills your matching jobs ask for that you don't have yet, and where to learn them." },
  { icon: FileText, t: "Résumés", s: "Get a résumé that suits the job, written from your own facts." },
  { icon: Mic, t: "Mock interviews", s: "Practise with an AI interviewer for a job you're tracking, and hear what to improve." },
  { icon: PanelsTopLeft, t: "Portfolio page", s: "Show your work, projects and courses on one link. It's private until you publish it." },
  { icon: Award, t: "Scholarships and student projects", s: "Find ones for your level, and see what each asks for and when it closes." },
  { icon: ListChecks, t: "Track your applications", s: "Know what you applied to, what's next and which interview is coming up." },
];

const EVERYDAY: Item[] = [
  { icon: Wrench, t: "Help with a job", s: "Find a plumber, a designer or another pro, and ask for a quote." },
  { icon: HeartPulse, t: "Someone to talk to", s: "Find a counsellor near you or online. We don't check licences, so please ask before you book." },
  { icon: Store, t: "Buy and sell", s: "Handmade and pre-loved things, with a chat to the seller before you meet." },
];

/** One card each; on a phone the icon sits beside the words, so eight of them stay a short scroll. */
function Cards({ items, tile, cols }: { items: Item[]; /** The cards' ground, against the section's. */ tile: string; cols: string }) {
  return (
    <ul className={cn("mt-6 grid grid-cols-1 gap-2.5 sm:mt-8 sm:grid-cols-2 sm:gap-4", cols)}>
      {items.map((f, i) => (
        <ScrollReveal as="li" key={f.t} delay={(i % 4) * 70}>
          <div className={cn("flex h-full gap-3.5 rounded-[20px] border border-line p-4 sm:block sm:p-5", tile)}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[12px] bg-brand-50 text-brand-600">
              <f.icon className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-[16px] font-semibold text-ink sm:mt-3">{f.t}</h3>
              <p className="mt-0.5 text-[14px] leading-relaxed text-ink-3 sm:mt-1">{f.s}</p>
            </div>
          </div>
        </ScrollReveal>
      ))}
    </ul>
  );
}

function CardSection({ id, ground, title, accent, children }: { id: string; ground: string; title: string; accent: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn("scroll-mt-16 py-12 md:py-20", ground)} aria-labelledby={`${id}-title`}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <h2 id={`${id}-title`} className="text-h2 font-semibold text-ink">
          {title} <span className="wj-gradient-text">{accent}</span>
        </h2>
        {children}
      </div>
    </section>
  );
}

export const CareerSection = () => (
  <CardSection id="career" ground="bg-surface-2" title="Find work," accent="and be ready for it.">
    <Cards items={CAREER} tile="bg-white" cols="lg:grid-cols-4" />
  </CardSection>
);

export const PeopleSection = () => (
  <CardSection id="people" ground="bg-white" title="Meet people" accent="who can help.">
    <Cards items={PEOPLE} tile="bg-surface-2" cols="lg:grid-cols-4" />
  </CardSection>
);

export const EverydaySection = () => (
  <CardSection id="everyday" ground="bg-surface-2" title="And for" accent="everyday life.">
    <Cards items={EVERYDAY} tile="bg-white" cols="lg:grid-cols-3" />
    <Link href="/features" className="mt-6 inline-flex min-h-10 items-center gap-1 text-[15px] font-semibold text-brand-600 hover:underline">
      See everything you can do <ArrowRight className="size-4" aria-hidden />
    </Link>
  </CardSection>
);
