"use client";
import type { PortfolioDraft, PortfolioSources, OpenTo, PreviewAround } from "@/domain/portfolio/portfolio";
import type { StoryPatch } from "@/domain/portfolio/story";
import { sections, xPost, type ShareMessage } from "@/wonderworks/listing/share";

export interface PortfolioStatus {
  id: string;
  slug: string | null;
  publishedAt: string | null;
  hash: string | null;
  openTo: OpenTo;
  takenDown: boolean;
}
export interface MyPortfolio {
  draft: PortfolioDraft;
  sources: PortfolioSources;
  status: PortfolioStatus | null;
  /** Where the page leads, for the preview's links. */
  around: PreviewAround;
}

async function call<T>(method: string, json?: unknown, keepalive = false): Promise<T> {
  const res = await fetch("/api/portfolio", { method, headers: { "content-type": "application/json" }, body: json === undefined ? undefined : JSON.stringify(json), keepalive });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

/** The member's own portfolio, from the browser. */
export const portfolioApi = {
  mine: () => call<MyPortfolio>("GET"),
  /** `leaving`: the page is going away, and the request outlives it. */
  save: (draft: PortfolioDraft, leaving = false) => call<{ slugProblem: string }>("PUT", { draft }, leaving),
  // Pressed in the preview, which shows exactly the page this hash names: the press is the confirmation.
  publish: (hash: string) => call<{ status: PortfolioStatus }>("POST", { action: "publish", hash, confirmed: true }),
  /** The page's first version, written from the choices saved so far; the caller shows it and saves it like any other change. */
  write: () => call<{ patch: StoryPatch; without?: "off" | "unavailable" | "today" }>("POST", { action: "write" }),
  unpublish: () => call("POST", { action: "unpublish" }),
  pictures: "/api/portfolio/media",
  addPicture: async (file: File): Promise<string> => {
    const { preparePhoto } = await import("@/wonderworks/photo");
    const fd = new FormData();
    fd.append("file", await preparePhoto(file));
    const res = await fetch("/api/portfolio/media", { method: "POST", body: fd });
    const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    if (!res.ok || !data.id) throw new Error(data.error ?? `Upload failed (${res.status})`);
    return data.id;
  },
};

export const portfolioPath = (slug: string) => `/p/${encodeURIComponent(slug)}`;

/** What Share says about a portfolio: the name and headline its page shows, and the link. */
export function portfolioMessage(name: string, headline: string, url: string): ShareMessage {
  const head = `${name}'s portfolio`;
  const text = sections(head, headline, url);
  return { subject: head, body: text, whatsapp: text, text: sections(head, headline), x: xPost(head, headline, "#Portfolio"), caption: text };
}
