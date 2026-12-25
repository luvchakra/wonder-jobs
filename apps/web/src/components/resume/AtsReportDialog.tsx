"use client";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type { AtsFinding, AtsReport, AtsSeverity } from "@/domain/resume/ats/check";
import type { UploadedResume } from "@/domain/resume/files";
import { Button } from "@/components/common/Button";
import { Fold } from "@/components/common/Fold";
import { Modal } from "@/components/common/Modal";
import { cn } from "@/lib/cn";

type State = { report: AtsReport } | { error: string; upgrade?: boolean } | null;

const GROUPS: { key: AtsSeverity; title: string }[] = [
  { key: "fix_first", title: "Fix first" },
  { key: "improve", title: "Improve" },
  { key: "tip", title: "Smaller things" },
];
/** Where a fix is made, when WonderWorks has a page for it. */
const FIX_AT: Partial<Record<NonNullable<AtsFinding["fix"]>["where"], { label: string; href: string }>> = {
  profile: { label: "Open Career Profile", href: "/app/career-dna" },
  builder: { label: "Create a résumé", href: "/app/resume-studio?tab=templates" },
};

function Finding({ f }: { f: AtsFinding }) {
  const at = f.fix && FIX_AT[f.fix.where];
  return (
    <li className="border-b border-line py-3 last:border-0">
      <p className="text-[14px] font-medium text-ink">{f.title}</p>
      <p className="text-[13px] text-ink-2">{f.detail}</p>
      {!!f.evidence?.length && (
        <ul className="mt-1.5 flex flex-col gap-1 border-l-2 border-line pl-3">
          {f.evidence.map((e, i) => (
            <li key={i} className="break-words text-[12px] text-ink-3">
              {e}
            </li>
          ))}
        </ul>
      )}
      {f.fix && (
        <p className="mt-1.5 text-[13px] text-ink">
          {f.fix.text}{" "}
          {at && (
            <a href={at.href} className="font-medium text-brand-600 underline">
              {at.label}
            </a>
          )}
        </p>
      )}
    </li>
  );
}

function Report({ report }: { report: AtsReport }) {
  const open = report.findings.filter((f) => f.status === "warn" || f.status === "fail");
  const passed = report.findings.filter((f) => f.status === "pass");
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-[28px] font-semibold tabular-nums text-ink">
          {report.score}
          <span className="text-[14px] font-normal text-ink-3"> out of 100</span>
        </p>
        <p className="text-[12px] text-ink-3">WonderWorks&apos; own check. Each employer&apos;s system reads résumés differently, and none publishes a score.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {report.categories.map((c) => {
          const share = c.possible ? c.earned / c.possible : 0;
          return (
            <li key={c.key} className="text-[13px]">
              <span className="flex justify-between gap-3 text-ink-2">
                {c.label}
                <span className="shrink-0 tabular-nums text-ink-3">
                  {c.earned} of {c.possible}
                </span>
              </span>
              <span className="mt-1 block h-1.5 rounded-full bg-bg-soft" aria-hidden>
                <span className={cn("block h-1.5 rounded-full", share >= 0.8 ? "bg-success-600" : share >= 0.5 ? "bg-warning-600" : "bg-danger-600")} style={{ width: `${share * 100}%` }} />
              </span>
            </li>
          );
        })}
      </ul>
      {GROUPS.map(({ key, title }) => {
        const list = open.filter((f) => f.severity === key);
        return list.length ? (
          <section key={key} aria-label={title}>
            <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
            <ul>
              {list.map((f) => (
                <Finding key={f.id} f={f} />
              ))}
            </ul>
          </section>
        ) : null;
      })}
      {!open.length && <p className="text-[14px] text-ink-2">Nothing to fix: every check passed.</p>}
      {!!passed.length && (
        <Fold title={`${passed.length} ${passed.length === 1 ? "check" : "checks"} passed`}>
          <ul className="flex flex-col gap-1.5">
            {passed.map((f) => (
              <li key={f.id} className="flex items-start gap-2 text-[13px] text-ink-2">
                <Check className="mt-0.5 size-4 shrink-0 text-success-600" aria-hidden />
                {f.title}
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </div>
  );
}

/** How an applicant-tracking system reads one of the person's own résumé files. Checked when opened; nothing is kept or changed. */
export function AtsReportDialog({ file, onClose }: { file: UploadedResume; onClose: () => void }) {
  const [state, setState] = useState<State>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let gone = false;
    void (async () => {
      let next: State;
      try {
        const res = await fetch(`/api/resume-files/${encodeURIComponent(file.id)}/ats`, { method: "POST", cache: "no-store" });
        const body = (await res.json().catch(() => ({}))) as { report?: AtsReport; error?: string; kind?: string };
        next = res.ok && body.report ? { report: body.report } : { error: body.error ?? "The check didn't work.", upgrade: body.kind === "plan" };
      } catch {
        next = { error: "The check didn't work. Check your connection." };
      }
      if (!gone) setState(next);
    })();
    return () => {
      gone = true;
    };
  }, [file.id, attempt]);

  return (
    <Modal open onClose={onClose} title="ATS report" description={file.filename} size="lg">
      {!state ? (
        <p role="status" className="py-6 text-center text-[14px] text-ink-3">
          Reading your résumé the way an applicant-tracking system does…
        </p>
      ) : "report" in state ? (
        <Report report={state.report} />
      ) : (
        <div role="alert" className="flex flex-col items-start gap-3">
          <p className="text-[14px] text-ink-2">{state.error}</p>
          {state.upgrade ? (
            <Button size="sm" href="/app/settings/billing">
              See plans
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setState(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}
