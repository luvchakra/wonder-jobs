import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { certificateByCode } from "@/server/skillup/study";
import { PRIVATE_PAGE } from "@/lib/robots";
import { WonderStarMark, WonderStarWord } from "@/wonderworks/brand/Logo";
import { PrintButton } from "./PrintButton";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ code: string }> };

const find = async (params: Props["params"]) => certificateByCode((await params).code).catch(() => null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await find(params);
  return { title: c ? `${c.name}: ${c.course}` : "Certificate not found", ...PRIVATE_PAGE };
}

/**
 * A Skill Up certificate, for anyone its owner gives the link to: it shows the certificate as the server holds it, so
 * the page itself is the check that it's real. It says "certificate of completion", never an industry certification.
 */
export default async function CertificatePage({ params }: Props) {
  const c = await find(params);
  return (
    <main className="grid min-h-dvh place-items-center bg-bg-soft px-4 py-8 text-ink print:bg-white print:p-0">
      {/* Prints on one landscape page. */}
      <style>{"@page { size: A4 landscape; margin: 10mm; } @media print { * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }"}</style>
      {c ? (
        <div className="w-full max-w-4xl">
          <article className="relative overflow-hidden rounded-[24px] border border-line bg-white px-6 py-9 text-center shadow-sm sm:px-14 sm:py-14 print:shadow-none">
            <div className="absolute inset-x-0 top-0 h-2.5 bg-gradient-to-r from-[var(--wj-mark-1,#6d28d9)] via-[var(--wj-mark-2,#7c3aed)] to-[var(--wj-mark-3,#db2777)]" aria-hidden />
            <div className="pointer-events-none absolute inset-3 rounded-[16px] border-2 border-brand-100" aria-hidden />
            <p className="flex items-center justify-center gap-2">
              <WonderStarMark className="h-8 w-auto" />
              <WonderStarWord className="text-[22px]" />
            </p>
            <p className="mt-7 text-[13px] font-semibold uppercase tracking-[0.18em] text-ink-3">Certificate of completion</p>
            <h1 className="mt-4 break-words text-[30px] font-bold leading-tight text-ink sm:text-[44px]">{c.name}</h1>
            <p className="mx-auto mt-4 max-w-xl text-[15.5px] leading-relaxed text-ink-2">completed the course and passed its exam</p>
            <h2 className="mt-3 text-[22px] font-bold leading-snug text-brand-700 sm:text-[28px]">{c.course}</h2>
            <dl className="mx-auto mt-8 flex max-w-md justify-center gap-10 text-[14px]">
              <div>
                <dt className="text-ink-3">Date</dt>
                <dd className="mt-0.5 font-semibold text-ink">{new Date(c.at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" })}</dd>
              </div>
              <div>
                <dt className="text-ink-3">Exam score</dt>
                <dd className="mt-0.5 font-semibold text-ink">{c.percent}%</dd>
              </div>
            </dl>
            <p className="mt-9 flex items-center justify-center gap-1.5 text-[13px] text-ink-3">
              <BadgeCheck className="size-4 text-success-600" aria-hidden /> Issued by WonderWorks Skill Up. This page confirms it&apos;s genuine.
            </p>
          </article>
          <div className="mt-5 flex flex-wrap justify-center gap-2.5 print:hidden">
            <PrintButton />
          </div>
        </div>
      ) : (
        <div className="max-w-md text-center">
          <h1 className="text-[22px] font-bold">We couldn&apos;t find this certificate</h1>
          <p className="mt-2 text-[15px] text-ink-3">The link may be incomplete, or its owner may have closed their account.</p>
          <Link href="/" className="mt-5 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
            Go to WonderWorks
          </Link>
        </div>
      )}
    </main>
  );
}
