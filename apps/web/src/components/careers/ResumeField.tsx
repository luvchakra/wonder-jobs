"use client";
import { useState } from "react";
import { FileText, Upload } from "lucide-react";
import { Input } from "@/components/common/Input";
import { RESUME_ACCEPT, formatBytes, resumeFileProblem } from "@/domain/resume/files";
import { cn } from "@/lib/cn";

/** The application as it is sent: JSON with a résumé link, or a multipart form when there's a file. */
export function applicationRequest(values: Record<string, string | boolean>, file: File | null): RequestInit {
  if (!file) return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values) };
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...values, resumeUrl: "" })) form.set(k, String(v));
  form.set("resume", file);
  return { method: "POST", body: form };
}

/**
 * The résumé on a careers page's apply form: a PDF or Word file, or a link for those who'd rather send one. Only one
 * of the two is ever set.
 */
export function ResumeField({ id, file, url, onChange, error, className }: { id: string; file: File | null; url: string; onChange: (v: { file: File | null; url: string }) => void; error?: string; className?: string }) {
  const [link, setLink] = useState(!!url);
  const [refused, setRefused] = useState<string | null>(null);
  const problem = refused ?? error;
  const describedBy = problem ? `${id}-error` : `${id}-hint`;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <span className="inline-flex items-center">
        <label htmlFor={id} className="text-[13px] font-medium text-ink-2">
          {link ? "Résumé link" : "Résumé"}
        </label>
        <span aria-hidden className="ml-0.5 text-[13px] font-medium text-danger-600">
          *
        </span>
      </span>
      {link ? (
        <Input id={id} type="url" inputMode="url" value={url} onChange={(e) => onChange({ file: null, url: e.target.value })} maxLength={500} placeholder="https://" required aria-invalid={!!problem || undefined} aria-describedby={describedBy} />
      ) : (
        <div className="relative flex min-h-11 items-center justify-center gap-2 rounded-[12px] border border-dashed border-line-strong px-4 py-2 text-[13.5px] font-medium text-brand-700 hover:border-brand-400 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-100">
          {file ? <FileText className="size-4 shrink-0" aria-hidden /> : <Upload className="size-4 shrink-0" aria-hidden />}
          <span className="min-w-0 truncate">{file ? file.name : "Upload your résumé"}</span>
          {file && <span className="shrink-0 font-normal text-ink-3">{formatBytes(file.size)} · Change</span>}
          <input
            id={id}
            type="file"
            accept={RESUME_ACCEPT}
            required
            aria-invalid={!!problem || undefined}
            aria-describedby={describedBy}
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={(e) => {
              const f = e.target.files?.[0];
              // Cleared so picking the same file again, once fixed, is still a change.
              e.target.value = "";
              if (!f) return;
              const bad = resumeFileProblem(f);
              setRefused(bad);
              onChange({ file: bad ? null : f, url: "" });
            }}
          />
        </div>
      )}
      {problem && (
        <p id={`${id}-error`} role={refused ? "alert" : undefined} className="text-xs text-danger-600">
          {problem}
        </p>
      )}
      <p className="text-xs text-ink-3">
        {!problem && <span id={`${id}-hint`}>{link ? "Google Drive, Dropbox, LinkedIn or your own site, open to anyone with the link. " : "PDF or Word, up to 3 MB. "}</span>}
        <button
          type="button"
          className="font-medium text-brand-600 hover:underline"
          onClick={() => {
            setLink(!link);
            setRefused(null);
            onChange({ file: null, url: "" });
          }}
        >
          {link ? "Upload a file instead" : "Use a link instead"}
        </button>
      </p>
    </div>
  );
}
