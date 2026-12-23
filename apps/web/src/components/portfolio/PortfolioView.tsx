import type { CSSProperties, ReactNode } from "react";
import { ACCENTS, ON_ACCENT, templateById } from "@/domain/portfolio/templates";
import type { PortfolioContent, PortfolioItem, PortfolioSection, SectionId } from "@/domain/portfolio/portfolio";
import { NET_STATUSES } from "@/domain/network/network";
import { topicsIn } from "@/domain/network/topics";
import { FONT_STACK, portfolioFonts } from "./fonts";
import css from "./portfolio.module.css";

/** In a two-column layout, what goes in the narrow one. */
const ASIDE: ReadonlySet<SectionId> = new Set(["skills", "links", "certifications", "interests", "communities"]);
const CHIPS: ReadonlySet<SectionId> = new Set(["skills", "interests"]);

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

function Title({ i, to }: { i: PortfolioItem; to?: string }) {
  const url = i.url && !i.linkLabel ? i.url : to;
  return <h3 className={css.itemTitle}>{url ? <a href={url} {...outside(url)}>{i.title}</a> : i.title}</h3>;
}

const Chip = ({ i, to }: { i: PortfolioItem; to?: string }) => <li>{to ? <a href={to}>{i.title}</a> : i.title}</li>;

function Entry({ i, src, to }: { i: PortfolioItem; src: (image: string) => string; to?: string }) {
  return (
    <li className={css.item} data-image={i.image ? "" : undefined}>
      {i.image && (
        // eslint-disable-next-line @next/next/no-img-element -- the member's own picture or a course's, from this site
        <img src={src(i.image)} alt="" loading="lazy" className={css.image} />
      )}
      <div className={css.itemBody}>
        <div className={css.itemHead}>
          <Title i={i} to={to} />
          {i.when && <span className={css.when}>{i.when}</span>}
        </div>
        {i.sub && <p className={css.sub}>{i.sub}</p>}
        {i.text && <p className={css.text}>{i.text}</p>}
        {!!i.points?.length && (
          <ul className={css.points}>
            {i.points.map((p, n) => (
              <li key={n}>{p}</li>
            ))}
          </ul>
        )}
        {!!i.tags?.length && <p className={css.tags}>{i.tags.join(", ")}</p>}
        {i.url && i.linkLabel && (
          <a href={i.url} {...outside(i.url)} className={css.proof}>
            {i.verified ? `${i.linkLabel}, verified by WonderWorks` : i.linkLabel}
          </a>
        )}
      </div>
    </li>
  );
}

function Section({ s, src, links }: { s: PortfolioSection; src: (image: string) => string; links?: PortfolioLinks }) {
  return (
    <section className={css.section} data-section={s.id}>
      <h2 className={css.sectionTitle}>{s.title}</h2>
      <div className={css.sectionBody}>
        {s.text && <div className={css.about}>{s.text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
        {CHIPS.has(s.id) ? (
          <ul className={css.chips}>
            {s.items.map((i) => (
              <Chip key={i.key} i={i} to={s.id === "interests" ? linkOf(i, links) : undefined} />
            ))}
          </ul>
        ) : s.id === "links" ? (
          <ul className={css.links}>
            {s.items.map((i) => (
              <li key={i.key}>
                <a href={i.url} {...outside(i.url ?? "")}>
                  {i.title}
                </a>
              </li>
            ))}
          </ul>
        ) : s.items.length > 0 ? (
          <ul className={css.items}>
            {s.items.map((i) => (
              <Entry key={i.key} i={i} src={src} to={s.id === "courses" ? linkOf(i, links) : undefined} />
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}

/**
 * A portfolio page, drawn from its content alone: the public page, the editor's preview and the template picker all show
 * this, so they can't differ. It sizes itself by its own width (container queries), so a preview in a phone-wide frame
 * looks as it does on a phone. Its look comes only from the template, never from the app's own theme.
 */
export function PortfolioView({ content: c, photoSrc, imageBase, actions, links }: { content: PortfolioContent; /** Where the photo is, when the page shows one. */ photoSrc?: string; /** The address the member's own pictures sit under. */ imageBase: string; /** Connect and Share, on the live page. */ actions?: ReactNode; /** On the live page: where its courses and interests lead. */ links?: PortfolioLinks }) {
  const t = templateById(c.template);
  const { mode, bg, panel, ink, muted, line } = t.palette;
  const font = FONT_STACK[c.font];
  const vars = { "--bg": bg, "--panel": panel, "--ink": ink, "--muted": muted, "--line": line, "--accent": ACCENTS[c.accent][mode], "--on-accent": ON_ACCENT[mode], "--head": font.head, "--body": font.body, colorScheme: mode } as CSSProperties;
  const src = (image: string) => (image.startsWith("/") ? image : `${imageBase}/${encodeURIComponent(image)}`);
  const two = t.layout === "sidebar" || t.layout === "console";
  const main = two ? c.sections.filter((s) => !ASIDE.has(s.id)) : c.sections;
  const aside = two ? c.sections.filter((s) => ASIDE.has(s.id)) : [];
  const statuses = NET_STATUSES.filter((s) => c.statuses.includes(s.id));
  return (
    <div className={`${css.frame} ${portfolioFonts}`} style={vars}>
      <article className={css.page} data-layout={t.layout} data-mode={mode} data-font={c.font}>
        <header className={css.hero}>
          <div className={css.heroIn}>
            {c.photo && photoSrc && (
              // eslint-disable-next-line @next/next/no-img-element -- the member's own photo, from this site
              <img src={photoSrc} alt="" className={css.photo} />
            )}
            <div className={css.who}>
              <h1 className={css.name}>{c.name}</h1>
              {c.headline && <p className={css.headline}>{c.headline}</p>}
              {(c.location || statuses.length > 0) && <p className={css.meta}>{[c.location, ...statuses.map((s) => s.label)].filter(Boolean).join(" · ")}</p>}
              {actions && <div className={css.actions}>{actions}</div>}
            </div>
          </div>
        </header>
        <div className={css.body} data-two={aside.length > 0 && main.length > 0 ? "" : undefined}>
          <div className={css.main}>
            {main.map((s) => (
              <Section key={s.id} s={s} src={src} links={links} />
            ))}
          </div>
          {aside.length > 0 && (
            <div className={css.aside}>
              {aside.map((s) => (
                <Section key={s.id} s={s} src={src} links={links} />
              ))}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
