"use client";
import { useEffect, useState } from "react";
import { Award } from "lucide-react";
import { networkApi } from "@/services/network/client";
import { useAuthStore } from "@/store/auth";
import { cn } from "@/lib/cn";

/** "Founding member", for the first members to join (domain/network/founding). Shown only where the server said so. */
export function FoundingBadge({ className }: { className?: string }) {
  return (
    <span className={cn("flex w-fit items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[12px] font-semibold text-brand-700", className)}>
      <Award className="size-3.5 shrink-0" aria-hidden /> Founding member
    </span>
  );
}

/** Asked once per account while the app is open. */
let asked: { who: string; answer: Promise<boolean> } | null = null;

/** The signed-in member's own badge, for You; nothing when they have none or it can't be read. */
export function MyFoundingBadge({ className }: { className?: string }) {
  const who = useAuthStore((s) => s.userId);
  const [founding, setFounding] = useState(false);
  useEffect(() => {
    if (!who) return;
    let here = true;
    if (asked?.who !== who) {
      const answer = networkApi.me().then((r) => !!r.founding);
      asked = { who, answer };
      answer.catch(() => (asked = null));
    }
    asked!.answer.then((f) => here && setFounding(f)).catch(() => undefined);
    return () => {
      here = false;
    };
  }, [who]);
  return founding ? <FoundingBadge className={className} /> : null;
}
