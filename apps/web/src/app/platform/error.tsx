"use client";
import { ErrorPage } from "@/components/feedback/ErrorPage";

/** An admin page broke: the admin menu around it keeps working. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPage error={error} retry={retry} home="/platform/jobs-lake" />;
}
