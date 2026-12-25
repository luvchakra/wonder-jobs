import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { PortfolioView } from "@/components/portfolio/PortfolioView";
import { Comments, Dock, LivePortfolio } from "@/components/portfolio/Live";
import { ReportPage } from "@/components/portfolio/PageActions";
import { LEVEL } from "@/domain/portfolio/portfolio";
import { templateById } from "@/domain/portfolio/templates";
import { authConfigured } from "@/lib/auth/config";
import { viewerOf } from "@/server/portfolio/file";
import { viewPortfolio } from "@/server/portfolio/portfolio";
import { nameOf, talkFor, talkOn } from "@/server/portfolio/talk";
import { topicsOf } from "@/domain/skills/courseCatalogue";
import { coursesOpenTo, coursesOpenToAll } from "@/server/skillup/catalogue";
import { WonderStarMark, WonderStarWord } from "@/wonderworks/brand/Logo";
import { brandName } from "@/domain/platform/brand";
import { loadBrand } from "@/server/platform/brand";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

const see = cache(async (slug: string) => {
  const viewer = await viewerOf();
  return { viewer, view: await viewPortfolio(slug, viewer) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const brand = await loadBrand();
  const { view } = await see((await params).slug);
  if (view.state !== "open") return { title: "Portfolio", robots: { index: false, follow: false } };
  const { name, headline } = view.content;
  const title = `${name}'s portfolio`;
  // Listed by search engines only if the member turned that on; never offered for AI training.
  return { title: { absolute: title }, description: headline || undefined, robots: view.indexable ? { index: true, follow: false } : { index: false, follow: false }, other: { robots: "noai, noimageai" }, openGraph: { title, description: headline || undefined, type: "profile", siteName: brandName(brand) }, twitter: { card: "summary_large_image", title, description: headline || undefined } };
}

/** A member's published portfolio: what they chose to show this visitor, and nothing else (server/portfolio decides). */
export default async function PublicPortfolioPage({ params }: Props) {
  const { slug } = await params;
  const { viewer, view } = await see(slug);
  if (view.state === "none") notFound();
  if (view.state === "closed") {
    const next = encodeURIComponent(`/p/${slug}`);
    const signIn = !viewer;
    const network = view.openTo === "network";
    return (
      <main id="main" className="grid min-h-dvh place-items-center bg-white px-6 text-center text-ink">
        <div className="max-w-sm">
          <h1 className="text-[24px] font-bold leading-tight">This page is for people on WonderWorks</h1>
          <p className="mt-2 text-[15px] text-ink-2">{!network ? "Only its owner's connections can open it." : signIn ? "Sign in to see it. You need to be on the WonderWorks network." : "Join the WonderWorks network to see it."}</p>
          <Link href={signIn ? `/sign-in?next=${next}` : network ? "/app/network/profile" : "/"} className="wj-gradient-bg mt-5 inline-flex h-11 items-center rounded-[12px] px-5 text-[15px] font-semibold text-white">
            {signIn ? "Sign in" : network ? "Join the network" : "Go to WonderWorks"}
          </Link>
        </div>
      </main>
    );
  }
  const { content, level, networkId } = view;
  const { bg, muted, line, mode } = templateById(content.template).palette;
  const mine = level === LEVEL.self;
  // Its courses open their public pages; its interests open Skill Up's topics, for visitors who have an account.
  const talking = talkOn(content);
  const [talk, as, open, browsable] = await Promise.all([talking ? talkFor(slug, viewer) : { likes: 0, liked: false, comments: [] }, talking && viewer ? nameOf(viewer) : "", coursesOpenToAll().catch(() => null), viewer ? coursesOpenTo(viewer).catch(() => null) : null]);
  const links = { courses: (open ?? []).map((c) => c.slug), topics: topicsOf(browsable ?? []).map((t) => t.id) };
  return (
    <main id="main" className="min-h-dvh" style={{ background: bg }}>
      {/* The rest of the last sheet, in Save as PDF, in the page's own colour. */}
      <style>{`@media print{body{background:${bg}!important}}`}</style>
      <LivePortfolio slug={slug} talk={talk} signedIn={!!viewer} open={talking}>
      <PortfolioView
        content={content}
        ids=""
        talk={talking ? <Comments as={as} mine={mine} /> : undefined}
        dock={<Dock name={content.name} headline={content.headline} content={content} photoSrc={`/p/${slug}/photo`} imageBase={`/p/${slug}/media`} forAll={view.openTo === "public"} />}
        links={links}
        photoSrc={`/p/${slug}/photo`}
        imageBase={`/p/${slug}/media`}
        actions={
          <>
            {mine ? <Link href="/app/network/portfolio">Edit my portfolio</Link> : networkId ? <Link href={`/app/network/${encodeURIComponent(networkId)}`}>{level === LEVEL.connection ? "View network profile" : "Connect on WonderWorks"}</Link> : null}
          </>
        }
      />
      </LivePortfolio>
      <footer className="px-6 pb-28 pt-5 text-[14px] print:hidden" style={{ background: bg, color: muted, borderTop: `1px solid ${line}` }}>
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <Link href={viewer && authConfigured() ? "/app/network/portfolio" : "/"} className="inline-flex min-h-10 items-center gap-2">
            Made with <WonderStarMark className="h-5 w-auto" />
            {mode === "light" ? <WonderStarWord className="text-[15px]" /> : <span className="font-semibold">WonderWorks</span>}
          </Link>
          {!mine && (viewer ? <div className="-mt-4 [&_button]:!text-[14px] [&_button]:!text-inherit"><ReportPage id={view.id} slug={slug} /></div> : <Link href={`/sign-in?next=${encodeURIComponent(`/p/${slug}`)}`} className="inline-flex min-h-10 items-center hover:underline">Report this page</Link>)}
        </div>
      </footer>
    </main>
  );
}
