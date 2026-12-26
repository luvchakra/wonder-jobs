"use client";
import { useSyncExternalStore } from "react";

const never = () => () => {};

/** Says a deletion worked, on the page it ends on (YourDataActions sends people to `/?account=deleted`). Read in the browser, so the landing page stays static. */
export function AccountDeletedNote() {
  const deleted = useSyncExternalStore(never, () => new URLSearchParams(window.location.search).get("account") === "deleted", () => false);
  if (!deleted) return null;
  return (
    <p role="status" className="mb-6 rounded-[12px] bg-success-100/60 px-4 py-3 text-[14px] text-ink">
      Your account and its data are deleted.
    </p>
  );
}
