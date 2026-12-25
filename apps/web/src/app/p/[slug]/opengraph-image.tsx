import { ImageResponse } from "next/og";
import { ACCENTS, ON_ACCENT, templateById } from "@/domain/portfolio/templates";
import { previewBrand } from "@/server/brandMark";
import { portfolioPhoto, viewPortfolio } from "@/server/portfolio/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const alt = "A portfolio";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * The card a shared link shows, in the page's own colours: always what someone not signed in may see, whoever asks, so
 * a page for network members or connections names no one here.
 */
export default async function PortfolioImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await viewPortfolio(slug, null).catch(() => ({ state: "none" as const }));
  const c = view.state === "open" ? view.content : null;
  const t = templateById(c?.template ?? "");
  const mode = t.palette.mode;
  // next/og reads PNG and JPEG, not WebP.
  const photo = c?.photo ? await portfolioPhoto(slug, null).then((p) => (p.mime === "image/webp" ? null : `data:${p.mime};base64,${p.bytes.toString("base64")}`), () => null) : null;
  const brand = await previewBrand();
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: ACCENTS[c?.accent ?? "violet"][mode], color: ON_ACCENT[mode] }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 48, flex: 1 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <span style={{ fontSize: c && c.name.length > 22 ? 76 : 96, fontWeight: 700, lineHeight: 1, letterSpacing: -4 }}>{c ? clip(c.name, 48) : "A portfolio on WonderWorks"}</span>
            {c?.headline && <span style={{ marginTop: 28, fontSize: 34, lineHeight: 1.35 }}>{clip(c.headline, 110)}</span>}
          </div>
          {photo && <img src={photo} alt="" width={260} height={260} style={{ width: 260, height: 260, borderRadius: 36, objectFit: "cover" }} />}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, fontWeight: 600 }}>
          <img src={brand.mark} alt="" width={44} height={44} />
          WonderWorks
        </div>
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=300" } },
  );
}
