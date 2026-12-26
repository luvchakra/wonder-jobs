"use client";
import { ShareButton } from "@/wonderworks/listing/ShareButton";
import { sharedLink } from "@/domain/growth/source";
import { track } from "@/lib/analytics";
import { shareFacts, shareMessage, shareUrl, type ShareJob } from "@/domain/jobs/share";
import { storyPath } from "@/wonderworks/listing/share";

/** A job card's Share: WhatsApp, Instagram, Facebook, X, email, copy link, or the phone's own share sheet, with the job's share image — all to the job's public page. WonderWorks' ShareButton, with Jobs' message. */
export function ShareJobButton({ job, className, post }: { job: ShareJob; className?: string; /** Also Post to my network, on a card. */ post?: boolean }) {
  return (
    <ShareButton
      label={`Share ${job.title} at ${job.company}`}
      title="Share this job"
      description={`${job.title} at ${job.company} · ${shareFacts(job)}`}
      className={className}
      post={post}
      onShared={(via) => track("job_shared", { via })}
      build={(origin, summary) => {
        const url = sharedLink(shareUrl(origin, job.id), "job");
        const page = `/j/${encodeURIComponent(job.id)}`;
        return { url, title: `${job.title} at ${job.company}`, message: shareMessage(job, url, origin, summary), image: storyPath(page), page };
      }}
    />
  );
}
