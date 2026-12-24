import type { Metadata } from "next";
import Link from "next/link";
import { NextResponse } from "next/server";
import { grievanceContact } from "@/content/privacy";
import { receiptDay, receiptLines, receiptStatus, RECEIPT_NOTE } from "@/domain/skills/courseReceipt";
import { PRIVATE_PAGE } from "@/lib/robots";
import { requireSession } from "@/server/auth";
import { myReceipt } from "@/server/skillup/receipt";
import { WonderStarMark, WonderStarWord } from "@/wonderworks/brand/Logo";
import { PrintReceipt } from "./PrintReceipt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Receipt", ...PRIVATE_PAGE };

/** The receipt for a course its reader bought, to print or save as a PDF. Nobody else's order opens here. */
export default async function ReceiptPage({ params }: { params: Promise<{ order: string }> }) {
  const { order } = await params;
  const session = await requireSession();
  const signedIn = !(session instanceof NextResponse);
  const r = signedIn ? await myReceipt(session, order).catch(() => undefined) : undefined;
  if (!signedIn || !r) {
    const failed = !signedIn || r === undefined;
    return (
      <main className="grid min-h-dvh place-items-center bg-bg-soft px-4 py-8 text-ink">
        <div className="max-w-md text-center">
          <h1 className="text-[22px] font-bold">{failed ? "Your receipt couldn't be opened" : "We couldn't find this receipt"}</h1>
          <p className="mt-2 text-[15px] text-ink-3">{failed ? "Open WonderWorks first, then try this page again." : "A receipt opens only for the account that paid. Check that you're signed in with the same one."}</p>
          <Link href="/app/skill-up" className="mt-5 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
            Go to Skill Up
          </Link>
        </div>
      </main>
    );
  }
  const lines = receiptLines(r);
  const status = receiptStatus(r);
  const contact = grievanceContact().email;
  const facts: [string, string][] = [
    ["Paid on", receiptDay(r.paidAt)],
    ...(session.name || session.email ? ([["Paid by", [session.name, session.email].filter(Boolean).join(", ")]] as [string, string][]) : []),
    ["Paid with", "Razorpay"],
    ["Order", r.orderId],
    ...(r.paymentId ? ([["Payment", r.paymentId]] as [string, string][]) : []),
  ];
  return (
    <main className="min-h-dvh bg-bg-soft px-4 py-8 text-ink print:bg-white print:p-0">
      <style>{"@page { size: A4; margin: 16mm; }"}</style>
      <div className="mx-auto w-full max-w-xl">
        <article className="rounded-[20px] border border-line bg-white p-6 sm:p-9 print:border-0 print:p-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2">
              <WonderStarMark className="h-7 w-auto" />
              <WonderStarWord className="text-[19px]" />
            </p>
            <h1 className="text-[20px] font-bold">Receipt</h1>
          </div>
          {r.test && <p className="mt-5 rounded-[12px] bg-warning-100 px-3 py-2 text-[14px] text-warning-600">Test payment: no money moved.</p>}
          {status && <p className="mt-5 rounded-[12px] bg-info-100 px-3 py-2 text-[14px] text-info-600">{status}</p>}
          <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-[14px]">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-ink-3">{k}</dt>
                <dd className="break-words text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-7 border-t border-line pt-5 text-[16px] font-semibold">{r.course}</h2>
          <p className="text-[13px] text-ink-3">Skill Up course</p>
          <dl className="mt-4 space-y-2 text-[14px]">
            {lines.map((l, i) => (
              <div key={l.label} className={i === lines.length - 1 ? "flex justify-between gap-4 border-t border-line pt-3 text-[16px] font-bold" : "flex justify-between gap-4 text-ink-2"}>
                <dt>{l.label}</dt>
                <dd className="tabular-nums">{l.amount}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-7 text-[13px] text-ink-3">
            {RECEIPT_NOTE}
            {contact && ` Questions: ${contact}`}
          </p>
        </article>
        <div className="mt-5 flex justify-center print:hidden">
          <PrintReceipt />
        </div>
      </div>
    </main>
  );
}
