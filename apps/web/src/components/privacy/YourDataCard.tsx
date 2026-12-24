"use client";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/common/Card";
import { grievanceContact } from "@/content/privacy";
import { YourDataActions } from "./YourDataActions";

/** Your data: what can be done with it, how it's handled and who to ask. */
export function YourDataCard() {
  const contact = grievanceContact();
  return (
    <Card id="your-data" className="mt-4 scroll-mt-20">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-ink">Your data</p>
          <p className="text-[13px] text-ink-2">
            Download everything stored for this account, or delete it. You can correct your profile any time in{" "}
            <Link href="/app/career-dna" className="text-brand-700 underline">
              Career Profile
            </Link>
            . How we handle it: <Link href="/privacy" className="text-brand-700 underline">privacy notice</Link>.
          </p>
          <div className="mt-3">
            <YourDataActions />
          </div>
          <p className="mt-3 text-[12px] text-ink-3">
            Questions or a complaint about your data:{" "}
            {contact.email ? (
              <>
                {contact.name ? `${contact.name}, ` : ""}
                <a href={`mailto:${contact.email}`} className="underline">
                  {contact.email}
                </a>
              </>
            ) : (
              <Link href="/contact" className="underline">
                the contact form (choose “Privacy request”)
              </Link>
            )}
            .
          </p>
        </div>
      </div>
    </Card>
  );
}
