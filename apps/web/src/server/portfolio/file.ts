import { NextResponse } from "next/server";
import { getSession, type Session } from "../auth";
import { HiringError } from "../hiring";

/** Who is looking, or null for someone not signed in. */
export const viewerOf = (): Promise<Session | null> => getSession().catch(() => null);

/**
 * A portfolio's picture or photo as a response. Kept only by the viewer's own browser, briefly: who may see it can
 * change at any moment, so no shared cache holds a copy.
 */
export async function fileResponse(read: () => Promise<{ mime: string; bytes: Buffer }>): Promise<NextResponse> {
  try {
    const f = await read();
    return new NextResponse(new Uint8Array(f.bytes), { headers: { "content-type": f.mime, "cache-control": "private, max-age=300", vary: "Cookie", "x-content-type-options": "nosniff", "content-disposition": "inline", "content-security-policy": "default-src 'none'; sandbox" } });
  } catch (e) {
    if (!(e instanceof HiringError)) console.error("[portfolio file]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: { "cache-control": "private, no-store" } });
  }
}
