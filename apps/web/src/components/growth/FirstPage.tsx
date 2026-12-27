"use client";
import { useEffect } from "react";
import { rememberFirstPage } from "@/lib/memberSource";

/** Notes in this tab where the visit began, for the moment someone joins (lib/memberSource.ts). Shows nothing. */
export function FirstPage() {
  useEffect(rememberFirstPage, []);
  return null;
}
