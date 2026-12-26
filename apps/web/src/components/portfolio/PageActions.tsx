"use client";
import { ReportListing } from "@/wonderworks/listing/ReportListing";
import { Toaster } from "@/components/feedback/Toast";

/** Report the page to WonderWorks, for someone signed in: enough reports take it down until an admin has looked. */
export function ReportPage({ id, slug }: { id: string; slug: string }) {
  return (
    <>
      <ReportListing module="portfolio" id={id} title={`/p/${slug}`} what="page" />
      <Toaster />
    </>
  );
}
