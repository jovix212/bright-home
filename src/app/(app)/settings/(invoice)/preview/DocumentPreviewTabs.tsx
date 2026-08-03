"use client";

import { useState } from "react";
import { DocPreview } from "@/components/DocPreview";

/**
 * Invoice / Receipt switcher.
 *
 * Both documents are rendered on the server and handed in as nodes, so
 * flipping between them is instant and needs no round trip — the point of this
 * screen is seeing a branding change land, and a spinner between tabs would
 * undercut that.
 */
export function DocumentPreviewTabs({
  invoice,
  receipt,
}: {
  invoice: React.ReactNode;
  receipt: React.ReactNode;
}) {
  const [mode, setMode] = useState<"invoice" | "receipt">("invoice");

  const tab = (value: "invoice" | "receipt", label: string) => {
    const active = mode === value;
    return (
      <button
        type="button"
        onClick={() => setMode(value)}
        aria-pressed={active}
        className={`px-3.5 py-1.5 rounded-full text-[13px] transition ${
          active
            ? "bg-[var(--foreground)] text-[var(--background)]"
            : "text-[var(--muted)] hover:bg-[var(--surface-soft)]"
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1">
        {tab("invoice", "Invoice")}
        {tab("receipt", "Receipt")}
        <span className="ml-2 text-xs text-[var(--muted)]">
          {mode === "invoice"
            ? "How an unpaid bill reaches the parent."
            : "The same record once marked paid."}
        </span>
      </div>

      <DocPreview>{mode === "invoice" ? invoice : receipt}</DocPreview>
    </div>
  );
}
