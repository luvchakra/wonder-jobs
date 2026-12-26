import type { Metadata } from "next";
import { brandMetadata } from "@/server/platform/brandMetadata";

// The admin gate and the shell are the platform layout's (app/platform/layout.tsx).
const META: Metadata = { title: "WonderWorks helper" };
export const generateMetadata = () => brandMetadata(META);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
