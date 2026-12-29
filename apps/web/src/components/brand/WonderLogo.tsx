import Image from "next/image";
import Link from "next/link";
import { brandFile, brandName, builtInLogo } from "@/domain/platform/brand";
import { currentBrand } from "@/lib/brand/current";
import { cn } from "@/lib/cn";

/**
 * The product's logo: the one uploaded in Admin → Settings → Branding, else the built-in artwork (`public/brand/`,
 * built by `scripts/brand-svg.py` from the identity sheet `docs/brand/wonderstar-identity.png`). The built-in artwork
 * has the built-in name drawn in it, so under another name with no logo of its own, the mark and the name in type stand
 * in. The wordmark's Deep Navy disappears on the product's dark surfaces, so pass `tone="dark"` on anything sitting on
 * ink/night backgrounds for the white-on-dark version.
 */
export type BrandTone = "light" | "dark";

const MARK = { src: "/brand/wonderstar-mark.svg", width: 120, height: 100 };
const LOGO: Record<BrandTone, string> = { light: "/brand/wonderstar-logo.svg", dark: "/brand/wonderstar-logo-white.svg" };
const LOGO_SIZE = { width: 731, height: 100 };

/** The logo's height in a public page's top bar: smaller on a narrow phone, so what stands beside it has room. */
export const BAR_LOGO = "clamp(18px, 5.4vw, 24px)";

/** The mark on its own, sized by height. Decorative by default — give the wrapper the label. */
export function WonderMark({ className, size = 28, alt = "" }: { className?: string; size?: number | string; alt?: string }) {
  const { icon } = currentBrand();
  const mark = icon ? { src: brandFile("icon", icon.v), width: icon.w, height: icon.h } : MARK;
  // shrink-0: this image is a flex item wherever it's used (TopBar's mobile header, sidebar rails). Without
  // it, a tight flex row (e.g. the mobile topbar competing with the search bar's `w-full`) applies the
  // default flex-shrink:1 to the <img> itself and squashes it well past its aspect-ratio-scaled width —
  // that's what made the mark look cut off and compressed.
  return <Image src={mark.src} alt={alt} aria-hidden={alt ? undefined : true} width={mark.width} height={mark.height} style={{ height: size, width: "auto" }} className={cn("select-none shrink-0", className)} priority unoptimized />;
}

/**
 * Mark + wordmark. `compact` drops the wordmark (collapsed sidebar, small screens). `size` is its height: pixels, or a
 * CSS length that follows the screen (`BAR_LOGO`). Where it has less room than its width, it gets smaller, never squashed
 * (give it `min-w-0 shrink` in a row it shares).
 */
export function WonderLogo({ href = "/", className, compact = false, size = 28, tone = "light" }: { href?: string | null; className?: string; compact?: boolean; size?: number | string; tone?: BrandTone }) {
  const brand = currentBrand();
  const height = typeof size === "number" ? `${size}px` : size;
  const own = tone === "dark" ? brand.logoDark : brand.logo;
  const art = own ? { src: brandFile(tone === "dark" ? "logo-dark" : "logo", own.v), width: own.w, height: own.h } : builtInLogo(brand) ? { src: LOGO[tone], ...LOGO_SIZE } : null;
  const content = compact ? (
    <WonderMark size={size} />
  ) : art ? (
    <Image src={art.src} alt="WonderWorks" width={art.width} height={art.height} style={{ height: size, width: "auto", maxWidth: "100%", objectFit: "contain", objectPosition: "left" }} className="select-none shrink-0" priority unoptimized />
  ) : (
    <span className="inline-flex min-w-0 items-center gap-2" role="img" aria-label="WonderWorks">
      <WonderMark size={size} />
      <span className={cn("truncate font-semibold tracking-tight", tone === "dark" ? "text-white" : "text-deep-navy")} style={{ fontSize: `calc(${height} * 0.78)`, lineHeight: height }}>
        {brandName(brand)}
      </span>
    </span>
  );
  if (!href) return <span className={cn("inline-flex items-center shrink-0", className)}>{content}</span>;
  return (
    <Link href={href} className={cn("inline-flex items-center shrink-0", className)} aria-label="WonderWorks home">
      {content}
    </Link>
  );
}
