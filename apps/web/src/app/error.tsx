"use client";
import { ErrorPage } from "@/components/feedback/ErrorPage";

/** Any page outside the app, or the app's own frame, broke. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPage error={error} retry={retry} whole />;
}
