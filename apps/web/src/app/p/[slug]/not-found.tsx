import Link from "next/link";

/** No portfolio at this address: never published, unpublished, taken down, or not for this visitor to know about. */
export default function NoPortfolio() {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-white px-6 text-center text-ink">
      <div className="max-w-sm">
        <h1 className="text-[24px] font-bold leading-tight">There&apos;s no page here</h1>
        <p className="mt-2 text-[15px] text-ink-2">The link may be mistyped, or its owner may have taken the page down.</p>
        <Link href="/" className="wj-gradient-bg mt-5 inline-flex h-11 items-center rounded-[12px] px-5 text-[15px] font-semibold text-white">
          Go to WonderWorks
        </Link>
      </div>
    </main>
  );
}
