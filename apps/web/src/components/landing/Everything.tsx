import Image from "next/image";
import { Award, BookOpenCheck, Briefcase, CalendarDays, Check, FileText, Handshake, ListChecks, MessagesSquare, Mic, PanelsTopLeft, Target, Users, type LucideIcon } from "lucide-react";
import { thumbnailOf } from "@/domain/skills/courses";
import { cn } from "@/lib/cn";
import { ScrollReveal } from "@/components/common/ScrollReveal";

/**
 * What a member can do here besides searching (owner, 2026-12-26: "update the WonderWorks landing page to include all the
 * features you are mentioning in the email"): learn, meet people, and get the job. Each line says only what the app does
 * today for a new member. Plain text on purpose: the page keeps one button. Home and Features pages.
 */
type Item = { icon: LucideIcon; t: string; s: string };

const TOPICS = ["AI", "AI governance", "Python", "SQL", "Data", "Cloud", "Cybersecurity", "Software development", "Design", "Spreadsheets", "English for work", "Communication", "Interview skills", "Business", "Product", "Marketing", "Finance", "Leadership"];
const LEARN = [
  "Short video lessons with captions, from beginner to advanced. Listen with the screen locked if you like.",
  "Most courses have quizzes, an exam and a WonderWorks certificate of completion with a link you can share. It isn't an industry qualification.",
  "Put courses in order as your own learning path, and pick up where you stopped on any device.",
];
/** A few courses' own covers: one for each kind of learner. */
const COVERS = ["generative-ai-basics", "python-for-data-analysis-season-1", "english-for-work", "cybersecurity-basics", "leadership-skills", "digital-marketing-basics"];

export function LearnSection() {
  return (
    <section id="learn" className="scroll-mt-16 bg-white py-14 md:py-28" aria-labelledby="learn-title">
      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
        <ScrollReveal>
          <p className="wj-eyebrow text-brand-700">Skill Up</p>
          <h2 id="learn-title" className="mt-3 text-h2 font-semibold text-ink">
            Free courses, <span className="wj-gradient-text">with certificates.</span>
          </h2>
          <ul className="mt-6 space-y-3">
            {LEARN.map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-ink-2">
                <Check className="mt-1 size-4 shrink-0 text-brand-600" aria-hidden /> {t}
              </li>
            ))}
          </ul>
          <ul className="mt-6 flex flex-wrap gap-2" aria-label="Course subjects">
            {TOPICS.map((t) => (
              <li key={t} className="rounded-full border border-line bg-surface-2 px-3 py-1 text-[13px] text-ink-2">
                {t}
              </li>
            ))}
          </ul>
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
  { icon: Users, t: "Your network", s: "Connect with people in your field or studying what you study, and message each other once you're connected. You choose who can find you and what they see." },
  { icon: MessagesSquare, t: "Communities", s: "Start one or join one. Hold discussions, approve who joins, and add moderators to look after it." },
  { icon: CalendarDays, t: "Events", s: "Find something to go to, or post a free event with its time, place and seats. When it's full, a waitlist fills any seat that opens." },
  { icon: Handshake, t: "Co-founders", s: "Look for someone to build with, or a team to join. Names and contact details stay hidden until you both agree." },
];

const CAREER: Item[] = [
  { icon: Briefcase, t: "Jobs and internships", s: "Real listings, each with its source named and the reason it fits you." },
  { icon: BookOpenCheck, t: "Teaching jobs", s: "Openings by subject, grade level and board." },
  { icon: Target, t: "Skills to build", s: "What the jobs that match you ask for and you don't have yet, and where to learn it." },
  { icon: FileText, t: "Résumés", s: "Written from your own facts, tailored to the job, ready as PDF or Word." },
  { icon: Mic, t: "Mock interviews", s: "Practise for a job you're tracking: an AI interviewer asks, you type your answers, and you get feedback." },
  { icon: PanelsTopLeft, t: "Your portfolio page", s: "One link with your work, projects and finished courses. Nothing is public until you publish it." },
  { icon: Award, t: "Scholarships and student projects", s: "For school, college and university students, with what each one asks for and when it closes." },
  { icon: ListChecks, t: "Application tracking", s: "Every application, follow-up and interview in one place, with what to do next." },
];

/** One card each; on a phone the icon sits beside the words, so eight of them stay a short scroll. */
function Cards({ items, tile }: { items: Item[]; /** The cards' ground, against the section's. */ tile: string }) {
  return (
    <ul className="mt-8 grid grid-cols-1 gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
      {items.map((f, i) => (
        <ScrollReveal as="li" key={f.t} delay={(i % 4) * 70}>
          <div className={cn("flex h-full gap-4 rounded-[22px] border border-line p-4 sm:block sm:p-6", tile)}>
            <span className="flex size-11 shrink-0 items-center justify-center rounded-[13px] bg-brand-50 text-brand-600">
              <f.icon className="size-5" aria-hidden />
            </span>
            <div>
              <h3 className="text-[17px] font-semibold text-ink sm:mt-4">{f.t}</h3>
              <p className="mt-1 text-[14px] leading-relaxed text-ink-3 sm:mt-1.5">{f.s}</p>
            </div>
          </div>
        </ScrollReveal>
      ))}
    </ul>
  );
}

export function PeopleSection() {
  return (
    <section id="people" className="scroll-mt-16 bg-surface-2 py-14 md:py-28" aria-labelledby="people-title">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal>
          <p className="wj-eyebrow text-brand-700">People</p>
          <h2 id="people-title" className="mt-3 text-h2 font-semibold text-ink">
            Meet people <span className="wj-gradient-text">worth knowing.</span>
          </h2>
        </ScrollReveal>
        <Cards items={PEOPLE} tile="bg-white" />
      </div>
    </section>
  );
}

export function CareerSection() {
  return (
    <section id="career" className="scroll-mt-16 bg-white py-14 md:py-28" aria-labelledby="career-title">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <ScrollReveal>
          <p className="wj-eyebrow text-brand-700">Work and study</p>
          <h2 id="career-title" className="mt-3 text-h2 font-semibold text-ink">
            From first search <span className="wj-gradient-text">to first day.</span>
          </h2>
        </ScrollReveal>
        <Cards items={CAREER} tile="bg-surface-2" />
      </div>
    </section>
  );
}
