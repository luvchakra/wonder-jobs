"use client";
import { useState } from "react";
import { Copy, Printer } from "lucide-react";
import { Button } from "@/components/common/Button";

export function PrintButton() {
  const [copied, setCopied] = useState(false);
  return (
    <>
      <Button size="lg" icon={<Printer className="size-4" aria-hidden />} onClick={() => window.print()}>
        Print or save as PDF
      </Button>
      <Button
        size="lg"
        variant="outline"
        icon={<Copy className="size-4" aria-hidden />}
        onClick={() =>
          navigator.clipboard
            .writeText(window.location.href)
            .then(() => setCopied(true))
            .catch(() => undefined)
        }
      >
        {copied ? "Link copied" : "Copy link"}
      </Button>
    </>
  );
}
