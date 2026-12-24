"use client";
import { Printer } from "lucide-react";
import { Button } from "@/components/common/Button";

export function PrintReceipt() {
  return (
    <Button size="lg" icon={<Printer className="size-4" aria-hidden />} onClick={() => window.print()}>
      Print or save as PDF
    </Button>
  );
}
