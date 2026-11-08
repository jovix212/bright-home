"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { closeAccountingMonth, reopenAccountingMonth } from "@/app/actions/accounting";

export function MonthControls({ month, label, closed, canClose }: { month: string; label: string; closed: boolean; canClose: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "confirm">("idle");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = (action: () => ReturnType<typeof closeAccountingMonth>) => start(async () => {
    setError("");
    const result = await action();
    if (!result.ok) { setError(result.error); return; }
    setMode("idle"); setReason(""); router.refresh();
  });

  if (mode === "idle") return <div className="flex flex-col items-end gap-1">
    <button type="button" className={closed ? "ops-link text-sm" : "ops-button-secondary"} disabled={!closed && !canClose} onClick={() => setMode("confirm")}>{closed ? "Reopen" : "Close month"}</button>
    {error && <span role="alert" className="ops-error">{error}</span>}
  </div>;
  return <div className="flex flex-wrap items-center justify-end gap-2">
    {closed
      ? <input className="ops-field max-w-56" value={reason} onChange={e => setReason(e.target.value)} placeholder="Why reopen? (for the log)" maxLength={500} aria-label={`Reason to reopen ${label}`} />
      : <span className="text-sm">Close {label}? Its figures will be frozen.</span>}
    <button type="button" className="ops-button-secondary" onClick={() => { setMode("idle"); setError(""); }} disabled={pending}>Cancel</button>
    <button type="button" className="ops-button-primary" disabled={pending || (closed && reason.trim().length < 5)}
      onClick={() => run(() => closed ? reopenAccountingMonth(month, reason) : closeAccountingMonth(month))}>{pending ? "Saving…" : closed ? "Reopen" : "Yes, close"}</button>
    {error && <span role="alert" className="ops-error basis-full text-right">{error}</span>}
  </div>;
}
