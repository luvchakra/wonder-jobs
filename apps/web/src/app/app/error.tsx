"use client";
import { ErrorPage } from "@/components/feedback/ErrorPage";

/** A page in the app broke: the menus around it keep working. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPage error={error} retry={retry} home="/app" />;
}
