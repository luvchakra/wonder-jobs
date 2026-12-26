import Link from "next/link";
import { type CSSProperties, type ReactNode } from "react";
import { ACCENTS, ON_ACCENT, templateById } from "@/domain/portfolio/templates";
import { factsOf, figureOf } from "@/domain/portfolio/facts";
import { sharedRows } from "@/domain/portfolio/rows";
import type { Way, Ways } from "@/domain/portfolio/ways";
import type { PortfolioContent, PortfolioItem, PortfolioSection, SectionId } from "@/domain/portfolio/portfolio";
import { NET_STATUSES } from "@/domain/network/network";
import { topicsIn } from "@/domain/network/topics";
import { Cover } from "./Cover";
import { FONT_STACK, portfolioFonts } from "./fonts";
import css from "./portfolio.module.css";

/** Where a page's own courses and interests lead inside WonderWorks. Worked out for each visitor, so nothing is stored with the page. */
export interface PortfolioLinks {
  /** Courses anyone may open. */
  courses: readonly string[];
  /** Skill Up topics this visitor can browse; empty for someone without an account. */
  topics: readonly string[];
}
function linkOf(i: PortfolioItem, links?: PortfolioLinks): string | undefined {
  if (!links) return undefined;
  if (i.key.startsWith("course:")) {
    const slug = i.key.slice("course:".length);
    return links.courses.includes(slug) ? `/s/skillup/${slug}` : undefined;
  }
  const topic = topicsIn(i.title).find((t) => links.topics.includes(t));
  return topic && `/app/skill-up?topic=${topic}`;
}
const outside = (url: string) => (/^https?:/i.test(url) ? { target: "_blank", rel: "noopener noreferrer nofollow ugc" } : {});

type Src = (image: string) => string;
type P = { items: PortfolioItem[]; src: Src; links?: PortfolioLinks };

function Name({ i, to }: { i: PortfolioItem; to?: string }) {
  const url = i.url && !i.linkLabel ? i.url : to;
  return <h3 className={css.itemTitle}>{url ? <a href={url} {...outside(url)}>{i.title}</a> : i.title}</h3>;
}
const Proof = ({ i }: { i: PortfolioItem }) =>
  i.url && i.linkLabel ? (
    <a href={i.url} {...outside(i.url)} className={css.proof}>
      {i.verified ? `${i.linkLabel}, verified by WonderWorks` : i.linkLabel}
    </a>
  ) : null;

/** The detail behind an entry: folded once a sentence or two already tells it, open while that's all there is. */
function Points({ i, more }: { i: PortfolioItem; more: string }) {
  if (!i.points?.length) return null;
  const list = (from: string[]) => (
    <ul className={css.points}>
      {from.map((p, n) => (
        <li key={n}>{p}</li>
      ))}
    </ul>
  );
  const shown = i.text ? 0 : 2;
  const rest = i.points.slice(shown);
  return (
    <>
      {shown > 0 && list(i.points.slice(0, shown))}
      {rest.length > 0 && (
        <details className={css.more}>
          <summary>{more}</summary>
          {list(rest)}
        </details>
      )}
    </>
  );
}

const Offers = ({ items }: P) => (
  <ul className={css.offers}>
    {items.map((i) => (
      <li key={i.key}>
        <Name i={i} />
        {i.text && <p data-as-written="" className={css.text}>{i.text}</p>}
      </li>
    ))}
  </ul>
);

const Wins = ({ items }: P) => (
  <ul className={css.wins}>
    {items.map((i) => {
      const figure = figureOf(i.title);
      return (
        <li key={i.key} data-figure={figure ? "" : undefined}>
          {figure && (
            <p className={css.figure} aria-hidden>
              {figure}
            </p>
          )}
          <Name i={i} />
          {i.text && <p data-as-written="" className={css.text}>{i.text}</p>}
          {i.sub && <p className={css.sub}>{i.sub}</p>}
        </li>
      );
    })}
  </ul>
);

const Work = ({ items, src }: P) => (
  <ul className={css.work}>
    {items.map((i) => (
      <li key={i.key}>
        <div className={css.shot}>
          {i.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- the member's own picture, from this site
            <img src={src(i.image)} alt="" loading="lazy" />
          ) : (
            <Cover seed={i.key + i.title} />
          )}
        </div>
        <div className={css.itemBody}>
          <Name i={i} />
          {(i.sub || i.when) && <p className={css.sub}>{[i.sub, i.when].filter(Boolean).join(", ")}</p>}
          {i.text && <p data-as-written="" className={css.text}>{i.text}</p>}
          <Points i={i} more="How it was done" />
          {!!i.tags?.length && <p className={css.tags}>{i.tags.join(", ")}</p>}
          <Proof i={i} />
        </div>
      </li>
    ))}
  </ul>
);

const Cards = ({ items, src, links }: P) => (
  <ul className={css.cards}>
    {items.map((i) => (
      <li key={i.key}>
        {i.image && (
          // eslint-disable-next-line @next/next/no-img-element -- a course's own picture, from this site
          <img src={src(i.image)} alt="" loading="lazy" className={css.cardImage} />
        )}
        <div className={css.itemBody}>
          <Name i={i} to={linkOf(i, links)} />
          {(i.sub || i.when) && <p className={css.sub}>{[i.sub, i.when].filter(Boolean).join(", ")}</p>}
          {i.text && <p data-as-written="" className={css.text}>{i.text}</p>}
          <Proof i={i} />
        </div>
      </li>
    ))}
  </ul>
);

const Journey = ({ items }: P) => (
  <ol className={css.journey}>
    {items.map((i) => (
      <li key={i.key}>
        <div className={css.itemBody}>
          {i.when && <p className={css.when}>{i.when}</p>}
          <Name i={i} />
          {i.sub && <p className={css.sub}>{i.sub}</p>}
        </div>
        {(i.text || !!i.points?.length || !!i.tags?.length) && (
          <div className={css.detail}>
            {i.text && <p data-as-written="" className={css.text}>{i.text}</p>}
            <Points i={i} more="More about this role" />
            {!!i.tags?.length && <p className={css.tags}>{i.tags.join(", ")}</p>}
          </div>
        )}
      </li>
    ))}
  </ol>
);

const Rows = ({ items }: P) => (
  <ul className={css.rows}>
    {items.map((i) => (
      <li key={i.key}>
        <div>
          <Name i={i} />
          {i.sub && <p className={css.sub}>{i.sub}</p>}
          {i.text && <p data-as-written="" className={css.text}>{i.text}</p>}
          {i.when && <p className={css.when}>{i.when}</p>}
          <Proof i={i} />
        </div>
      </li>
    ))}
  </ul>
);

const Posts = ({ items }: P) => (
  <ul className={css.posts}>
    {items.map((i) => (
      <li key={i.key}>
        <p data-as-written="" className={css.quote}>{i.title}</p>
        {i.when && <p className={css.when}>{i.when}</p>}
      </li>
    ))}
  </ul>
);

const Chips = ({ items, links }: P) => (
  <ul className={css.chips}>
    {items.map((i) => {
      const to = i.key.startsWith("skill:") ? undefined : linkOf(i, links);
      return <li key={i.key}>{to ? <a href={to}>{i.title}</a> : i.title}</li>;
    })}
  </ul>
);

const WayLink = ({ way, className }: { way: Way; className?: string }) => (
  <Link href={way.href} prefetch={false} className={className}>
    {way.label}
  </Link>
);

const BODY: Partial<Record<SectionId, (p: P) => ReactNode>> = { offers: Offers, highlights: Wins, work: Work, courses: Cards, listings: Cards, experience: Journey, education: Rows, certifications: Rows, publications: Rows, communities: Rows, posts: Posts, skills: Chips, interests: Chips };
/** What the page's own menu leads to, when it's there; the quieter sections are found by reading on. */
const MENU: readonly SectionId[] = ["about", "offers", "work", "experience", "highlights", "publications", "courses", "skills", "listings", "education"];
const MENU_MOST = 5;

/** Past this an About is set in columns; shorter, it's set large across the page. */
const LONG_ABOUT = 420;

/**
 * A portfolio (owner, 2026-12-25: "a fully functional website or a one pager portal for that particular user … that
 * feel of a CV, but it's not actually a CV"), drawn from its content alone: the live page, the editor's preview and the
 * template picker all show this, so they can't differ. One markup; a template's layout decides the composition. It sizes
 * itself by its own width (container queries), so a preview in a phone-wide frame looks as it does on a phone. Its look
 * comes only from the template, never from the app's own theme.
 */
export function PortfolioView({ content: c, photoSrc, imageBase, ways, links, ids, talk, dock, now }: { content: PortfolioContent; /** Where the photo is, when the page shows one. */ photoSrc?: string; /** The address the member's own pictures sit under. */ imageBase: string; /** The buttons this viewer gets, leading on into WonderWorks (domain/portfolio/ways.ts). */ ways?: Ways; /** On the live page: where its courses and interests lead. */ links?: PortfolioLinks; /** Put before the sections' ids, so its menu works; without it (a small picture of the page) nothing is linked. */ ids?: string; /** Comments, under the page. */ talk?: ReactNode; /** Like, comment, share and download. */ dock?: ReactNode; now?: Date }) {
  const t = templateById(c.template);
  const { mode, bg, panel, ink, muted, line } = t.palette;
  const font = FONT_STACK[c.font];
  const vars = { "--bg": bg, "--panel": panel, "--ink": ink, "--muted": muted, "--line": line, "--accent": ACCENTS[c.accent][mode], "--on-accent": ON_ACCENT[mode], "--head": font.head, "--body": font.body, "--blend": mode === "light" ? "multiply" : "screen", colorScheme: mode } as CSSProperties;
  const src: Src = (image) => (image.startsWith("/") ? image : `${imageBase}/${encodeURIComponent(image)}`);
  const contact = c.sections.find((s) => s.id === "links");
  const sections = c.sections.filter((s) => s.id !== "links");
  const statuses = NET_STATUSES.filter((s) => c.statuses.includes(s.id));
  const facts = factsOf({ sections }, now ?? new Date());
  const idOf = (id: string) => (ids === undefined ? undefined : `${ids}${id}`);
  const go = (id: string) => (ids === undefined ? undefined : `#${ids}${id}`);
  const hero = ways?.hero.length ? ways.hero.map((w) => <WayLink key={w.href} way={w} />) : null;
  const reach = !!(contact || c.closing || hero);
  const inMenu = sections.filter((s) => MENU.includes(s.id));
  const menu = [...MENU.filter((id) => inMenu.some((s) => s.id === id)).slice(0, MENU_MOST)];
  const entries: { id: string; title: string }[] = [...inMenu.filter((s) => menu.includes(s.id)).map((s) => ({ id: s.id, title: s.title })), ...(reach ? [{ id: "contact", title: "Contact" }] : [])];
  const nav = entries.map((e) => (
    <li key={e.id}>
      <a href={go(e.id)}>{e.title}</a>
    </li>
  ));
  const work = sections.find((s) => s.id === "work");
  const shares = sharedRows(sections);
  return (
    <div className={`${css.frame} ${portfolioFonts}`} style={vars}>
      <article className={css.page} data-layout={t.layout} data-mode={mode} data-font={c.font} data-photo={c.photo && photoSrc ? "" : undefined} data-tagline={c.tagline ? "" : undefined} id={idOf("top")}>
        <div className={css.lead}>
          {entries.length > 1 && (
            <nav className={css.nav} aria-label="On this page">
              <a href={go("top")} className={css.brand}>
                {c.name}
              </a>
              <ul className={css.navLinks}>{nav}</ul>
              <details className={css.menu}>
                <summary>Menu</summary>
                <ul>{nav}</ul>
              </details>
            </nav>
          )}
          <header className={css.hero}>
            <div className={css.heroIn}>
              <div className={css.who}>
                {statuses.length > 0 && <p className={css.status}>{statuses.map((s) => s.label).join(", ")}</p>}
                <h1 data-as-written="" className={css.name}>{c.name}</h1>
                {c.headline && <p className={css.headline}>{[c.headline, c.location].filter(Boolean).join(", ")}</p>}
                {!c.headline && c.location && <p className={css.headline}>{c.location}</p>}
                {c.tagline && <p className={css.tagline}>{c.tagline}</p>}
                <div className={css.actions}>
                  {hero}
                  {work && <a href={go("work")}>See my work</a>}
                  {!hero && contact && <a href={go("contact")}>Get in touch</a>}
                </div>
              </div>
              <div className={css.portrait}>
                {c.photo && photoSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element -- the member's own photo, from this site
                  <img src={photoSrc} alt="" />
                ) : (
                  <Cover seed={c.name} tiles />
                )}
              </div>
              {facts.length > 1 && (
                <dl className={css.facts}>
                  {facts.map((f) => (
                    <div key={f.label}>
                      <dt>{f.label}</dt>
                      <dd>{f.n}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </header>
        </div>
        <div className={css.body}>
          {sections.map((s: PortfolioSection) => {
            const Body = BODY[s.id];
            return (
              <section key={s.id} id={idOf(s.id)} className={css.section} data-section={s.id} data-share={shares.get(s.id)}>
                <h2 data-as-written="" className={css.sectionTitle}>{s.title}</h2>
                <div className={css.sectionBody}>
                  {s.text && (
                    <div className={css.about} data-long={s.text.length > LONG_ABOUT ? "" : undefined}>
                      {s.text.split(/\n{2,}/).map((p, i) => (
                        <p key={i}>{p}</p>
                      ))}
                    </div>
                  )}
                  {Body && s.items.length > 0 && <Body items={s.items} src={src} links={links} />}
                  {ways?.at[s.id] && <WayLink way={ways.at[s.id]!} className={css.way} />}
                </div>
              </section>
            );
          })}
        </div>
        {reach && (
          <section id={idOf("contact")} className={css.contact}>
            <div className={css.contactIn}>
              <h2 className={css.closing}>{c.closing || "Get in touch"}</h2>
              {hero && <div className={css.actions}>{hero}</div>}
              {contact && (
                <ul className={css.links}>
                  {contact.items.map((i) => (
                    <li key={i.key}>
                      <a href={i.url} {...outside(i.url ?? "")}>
                        {i.title}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
        {!!ways?.end.length && (
          <nav className={css.ways} aria-label="More on WonderWorks">
            {ways.end.map((w) => (
              <WayLink key={w.href} way={w} className={css.way} />
            ))}
          </nav>
        )}
        {talk && (
          <section id={idOf("comments")} className={css.talk} aria-label="Comments">
            {talk}
          </section>
        )}
        {dock}
      </article>
    </div>
  );
}
