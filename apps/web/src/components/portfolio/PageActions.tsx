"use client";
import { useState } from "react";
import { ReportListing } from "@/wonderworks/listing/ReportListing";
import { Toaster } from "@/components/feedback/Toast";

/** Share on the live page: the phone's own sheet, or the link copied. */
export function ShareLink({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href.split(/[?#]/)[0];
    if (typeof navigator.share === "function") return void navigator.share({ title: `${name}'s portfolio`, url }).catch(() => undefined);
    await navigator.clipboard?.writeText(url).then(() => setCopied(true), () => undefined);
  };
  return (
    <button type="button" onClick={share}>
      {copied ? "Link copied" : "Share"}
    </button>
  );
}

export function PrintPage() {
  return (
    <button type="button" onClick={() => window.print()} className="min-h-10 hover:underline">
      Save as PDF
    </button>
  );
}

/** Report the page to WonderWorks, for someone signed in: enough reports take it down until an admin has looked. */
export function ReportPage({ id, slug }: { id: string; slug: string }) {
  return (
    <>
      <ReportListing module="portfolio" id={id} title={`/p/${slug}`} what="page" />
      <Toaster />
    </>
  );
}
