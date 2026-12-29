import Link from "next/link";
import { FreeNotice } from "@/components/billing/FreeNotice";
import { AccountDeletedNote } from "@/components/privacy/AccountDeletedNote";
import { SocialLinks } from "@/components/brand/SocialLinks";
import { WonderLogo } from "@/components/brand/WonderLogo";
import { VISITOR_HOME, findOpenToVisitors } from "@/domain/growth/visitorFind";

/**
 * The quiet landing page (the default): one page (owner, 2026-11-07: "i want the landing page of WonderWorks to be like [zenhabits.net].
 * minimum words, just few bullet points on how this application can enrich the life of its user. add basic branding
 * stuff. overall just 1 page. subtle cta. no pricing info on landing page"). One narrow column, the wordmark, a line, a
 * few bullets, a text link to begin. The detail lives on /features, /about and /help; the contact form on /contact.
 */
const WAYS = [
  "Learn for free: courses in AI, data, cloud, cybersecurity, English for work, business and more, most with quizzes and a certificate of completion.",
  "Find work that fits you: jobs, internships, teaching and part-time roles, with the source named and every match explained.",
  "Get ready for it: the skills to build, a résumé from your own facts, a mock interview, and one place to track every application.",
  "Meet people: connect and message, start or join a community, post a free event, or find a co-founder.",
  "Show your work: a portfolio page with your projects and finished courses, on one link.",
  "Study further: scholarships and student projects that match your level and field.",
  "Get help when you need it: a pro for the home, or a counsellor to talk to.",
  "Buy and sell handmade and pre-loved items.",
  "Spend less time searching. Wonder reads the sources, names each one, and leaves the choices to you.",
];

export function QuietLanding({ gift = null, freeUntil = null }: { gift?: string | null; /** The last free day, while everything is free for everyone. */ freeUntil?: string | null }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-ink">
      <header className="mx-auto flex w-full max-w-[640px] items-center justify-between gap-3 px-6 pt-6">
        <WonderLogo size={26} className="min-w-0 shrink" />
        <Link href="/sign-in" className="shrink-0 whitespace-nowrap text-[14px] text-ink-3 transition-colors hover:text-ink">
          Sign in
        </Link>
      </header>

      <main id="main" className="mx-auto w-full max-w-[640px] flex-1 px-6 pb-6 pt-8 sm:pt-12">
        <AccountDeletedNote />
        <h1 className="text-[26px] font-semibold leading-[1.2] tracking-tight text-ink sm:text-[32px]">
          Your next opportunity is out there.
          <br />
          <span className="wj-gradient-text">Wonder finds it.</span>
        </h1>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-2">Less time searching, more time living.</p>

        <ul className="mt-6 flex flex-col gap-2.5 text-[15.5px] leading-snug text-ink-2">
          {WAYS.map((w) => (
            <li key={w} className="flex gap-4">
              <span className="mt-[0.55em] size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden />
              <span>{w}</span>
            </li>
          ))}
        </ul>

        {/* The one call to action, kept quiet: a link, not a banner. */}
        <p className="mt-7 text-[16px]">
          <Link href="/sign-up" className="font-medium text-brand-600 underline decoration-brand-200 underline-offset-[6px] transition-colors hover:decoration-brand-600">
            Get started →
          </Link>
          {findOpenToVisitors() && (
            <Link href={VISITOR_HOME} prefetch={false} className="ml-6 text-ink-2 underline decoration-line-strong underline-offset-[6px] transition-colors hover:text-ink">
              Search without an account
            </Link>
          )}
        </p>
        {/* The launch gift (owner, 2026-11-28), quietly under the link; while everything is free, the footer says so instead. */}
        {!freeUntil && gift && <p className="mt-2 text-[14px] text-ink-3">{gift}</p>}
      </main>

      <footer className="mx-auto w-full max-w-[640px] px-6 pb-6 text-[13px] text-ink-4">
        <nav aria-label="More" className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4">
          {[
            ["/features", "Features"],
            ["/about", "About"],
            ["/contact", "Contact"],
            ["/privacy", "Privacy"],
            ["/terms", "Terms"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="hover:text-ink">
              {label}
            </Link>
          ))}
        </nav>
        <SocialLinks className="mt-4" />
        {freeUntil && <FreeNotice until={freeUntil} feedbackHref="/contact" className="mt-2 text-[12px]" />}
        <p className="mt-2">© {new Date().getFullYear()} WonderWorks</p>
      </footer>
    </div>
  );
}
