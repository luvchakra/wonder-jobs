import type { Instrumentation } from "next";

/** Next calls this for every page or route that threw and wasn't caught: the team hears of it (server/platform/crash.ts). */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME === "edge") return;
  const { requestCrashed } = await import("@/server/platform/crash");
  await requestCrashed(error, context.routePath);
};
