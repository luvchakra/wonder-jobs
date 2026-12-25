/** Runs before the app starts: an error in our own code that no error page caught is reported (lib/crash.ts, loaded only then). */
function heard(error: unknown) {
  const stack = error instanceof Error ? (error.stack ?? "") : "";
  // Our own files only: extensions and scripts other apps put in the page fail on their own account.
  if (!stack.includes("/_next/") || /-extension:\/\/|webkit-masked-url/.test(stack)) return;
  void import("@/lib/crash").then((m) => m.reportBrowserCrash(error)).catch(() => undefined);
}

window.addEventListener("error", (e) => heard(e.error));
window.addEventListener("unhandledrejection", (e) => heard(e.reason));
