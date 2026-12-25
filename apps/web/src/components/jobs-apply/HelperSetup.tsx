"use client";
import { useSyncExternalStore } from "react";
import { Copy, Download, Loader2 } from "lucide-react";
import { EXTENSION_STORE_URL } from "@/content/extensionRelease";
import { Button } from "@/components/common/Button";
import { toast } from "@/components/feedback/Toast";

const never = () => () => undefined;
/** Chrome, Edge, Brave and the other browsers the helper can be added to; only they have `userAgentData`. */
const canAddHelper = () => "userAgentData" in navigator;

/**
 * How to get the browser helper, for a computer that doesn't have it (WJ-1551). The page keeps listening for the
 * helper while this shows, so it goes on by itself once the helper is there: nothing here says "done" or "reload".
 */
export function HelperSetup({ onSetUp }: { onSetUp: () => void }) {
  const supported = useSyncExternalStore(never, canAddHelper, () => true);
  if (!supported) return <p className="text-[13px] text-ink-2">The helper works in Chrome, Edge and Brave on a computer. Open this page in one of them to set it up.</p>;
  const button = EXTENSION_STORE_URL ? (
    <Button size="sm" href={EXTENSION_STORE_URL} external onClick={onSetUp}>
      Add to Chrome
    </Button>
  ) : (
    // A plain link: the file downloads and the page stays.
    <a href="/wonderjobs-extension.zip" download onClick={onSetUp} className="inline-flex min-h-10 items-center gap-2 rounded-[12px] bg-brand-500 px-4 text-[13px] font-semibold text-white hover:bg-brand-600">
      <Download className="size-4" aria-hidden /> Download the helper
    </a>
  );
  const steps: React.ReactNode[] = EXTENSION_STORE_URL
    ? [button]
    : [
        <>
          {button}
          <span className="mt-1 block">Unzip it into a folder you&apos;ll keep.</span>
        </>,
        <>
          Open{" "}
          <button
            type="button"
            className="inline-flex items-center gap-1 font-medium text-brand-600 hover:underline"
            aria-label="Copy chrome://extensions"
            onClick={() =>
              void navigator.clipboard.writeText("chrome://extensions").then(
                () => toast.success("Copied", "Paste it into a new tab's address bar."),
                () => toast.error("Couldn't copy", "Type chrome://extensions into a new tab."),
              )
            }
          >
            chrome://extensions <Copy className="size-3.5" aria-hidden />
          </button>{" "}
          in a new tab and turn on <strong className="font-medium text-ink">Developer mode</strong>, top right.
        </>,
        <>
          Choose <strong className="font-medium text-ink">Load unpacked</strong> and pick the folder you unzipped.
        </>,
      ];
  steps.push(
    <>
      On the page the helper opens, choose <strong className="font-medium text-ink">Agree and turn on</strong>, then come back here.
    </>,
  );
  return (
    <>
      <ol className="flex flex-col gap-3">
        {steps.map((step, i) => (
          <li key={i} className="flex items-start gap-3 text-[13px] text-ink-2">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[12px] font-semibold text-brand-700">{i + 1}</span>
            <span className="min-w-0 flex-1 pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      <p role="status" className="mt-4 flex items-center gap-2 text-[12px] text-ink-3">
        <Loader2 className="size-3.5 animate-spin" aria-hidden /> Looking for the helper. This page carries on by itself when it&apos;s there.
      </p>
    </>
  );
}
