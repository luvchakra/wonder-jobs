"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RelatedCommunity } from "@/domain/network/topics";
import { readUserCookie } from "@/lib/auth/browser";
import { useDebounced } from "@/lib/useDebounce";
import { communityApi } from "@/services/network/client";
import { CommunityAvatar } from "./community";

const KEEP_MS = 5 * 60_000;
/** Answers kept a few minutes, so going back and forth on Find asks nothing again. */
const kept = new Map<string, { at: number; found: Promise<RelatedCommunity | undefined> }>();
function fitting(q: string): Promise<RelatedCommunity | undefined> {
  const key = `${readUserCookie() ?? ""}|${q}`;
  const had = kept.get(key);
  if (had && Date.now() - had.at < KEEP_MS) return had.found;
  // A failed read isn't kept; the results simply show no community.
  const found = communityApi.related({ q }).then((r) => r.communities[0], () => void kept.delete(key));
  kept.set(key, { at: Date.now(), found });
  if (kept.size > 30) kept.delete(kept.keys().next().value!);
  return found;
}

/** The community that best fits the words searched, once they've settled; undefined when none does, or the viewer isn't on the network. */
export function useCommunityFor(query: string): RelatedCommunity | undefined {
  const q = useDebounced(query.trim().toLowerCase(), 600);
  const [got, setGot] = useState<{ q: string; c?: RelatedCommunity }>();
  useEffect(() => {
    if (!q) return;
    let live = true;
    void fitting(q).then((c) => live && setGot({ q, c }));
    return () => {
      live = false;
    };
  }, [q]);
  return q && got?.q === q ? got.c : undefined;
}

/** That community in Find's row of suggestions, the same size as a course there. */
export function CommunityHint({ c, className }: { c: RelatedCommunity; className?: string }) {
  return (
    <Link href={`/app/network/communities/${c.id}`} className={className}>
      <CommunityAvatar c={c} size={38} className="ml-1" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold leading-5 text-ink">{c.name}</span>
        <span className="block truncate text-[12px] leading-4 text-ink-3">
          Community · {c.members} member{c.members === 1 ? "" : "s"}
          {c.joined ? " · Joined" : ""}
        </span>
      </span>
    </Link>
  );
}
