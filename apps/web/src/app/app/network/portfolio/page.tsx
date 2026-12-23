import type { Metadata } from "next";
import { PortfolioEditor } from "@/components/portfolio/Editor";

export const metadata: Metadata = { title: "My portfolio" };

/** The member's own portfolio page, to design, fill and publish. */
export default function PortfolioPage() {
  return <PortfolioEditor />;
}
