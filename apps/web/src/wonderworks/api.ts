"use client";
import { VISITOR_HEADER } from "@/domain/growth/visitorFind";
import { onVisitorPage } from "@/lib/mode";
import { visitorMark } from "@/lib/notCounted";

/** A JSON call to a module's API; a non-2xx answer throws its message (and status). */
export async function call<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, { method: init?.method ?? (init?.body ? "POST" : "GET"), headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...(onVisitorPage() ? { [VISITOR_HEADER]: visitorMark() } : {}) }, body: init?.body ? JSON.stringify(init.body) : undefined, cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status });
  return data;
}
