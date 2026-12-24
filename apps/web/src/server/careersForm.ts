import { z } from "zod";
import { MAX_RESUME_FILE_BYTES } from "./resume/fileValidation";
import { HiringError } from "./hiring";

/**
 * What an applicant sends from a careers page: JSON with a résumé link, or a multipart form with the résumé itself as
 * `resume` and the same fields as text. Shared by every careers route that takes applications.
 */
export const applicationFields = {
  name: z.string().max(200),
  email: z.string().max(200),
  phone: z.string().max(60).optional(),
  location: z.string().max(200).optional(),
  linkedinUrl: z.string().max(600).optional(),
  resumeUrl: z.string().max(600).optional(),
  coverNote: z.string().max(5000).optional(),
  consent: z.boolean(),
  // Only a multipart form can carry one: JSON has no Buffer.
  resume: z.object({ name: z.string().max(500), bytes: z.instanceof(Buffer) }).optional(),
};

const TOO_BIG = "That file is over 3 MB. Export a smaller PDF (most résumés are under 1 MB).";

/** The request's body as plain fields. A file past the limit is refused before it is read where the length says so. */
export async function readApplicationForm(req: Request): Promise<unknown> {
  if (!/^multipart\/form-data\b/i.test(req.headers.get("content-type") ?? "")) return req.json();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_RESUME_FILE_BYTES + 64 * 1024) throw new HiringError(TOO_BIG);
  const out: Record<string, unknown> = {};
  for (const [k, v] of await req.formData()) {
    if (typeof v === "string") out[k] = k === "consent" ? v === "true" : v;
    else if (k === "resume") {
      if (v.size > MAX_RESUME_FILE_BYTES) throw new HiringError(TOO_BIG);
      out.resume = { name: v.name.slice(0, 500), bytes: Buffer.from(await v.arrayBuffer()) };
    }
  }
  return out;
}

/** The same form, to send on: multipart when there is a file. */
export function applicationFormData(fields: Record<string, string | boolean | undefined>, resume: { name: string; bytes: Buffer }): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.set(k, String(v));
  form.set("resume", new Blob([new Uint8Array(resume.bytes)]), resume.name);
  return form;
}
