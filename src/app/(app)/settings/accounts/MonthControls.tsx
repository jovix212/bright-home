"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { closeAccountingMonth, reopenAccountingMonth, rebuildBooksStep } from "@/app/actions/accounting";
import type { RebuildCursor } from "@/lib/accounting";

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

/** Shown only while the books disagree with the records (including straight after the module is switched on). */
export function RebuildBooks() {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState(""), [error, setError] = useState(""), [progress, setProgress] = useState("");
  const [pending, start] = useTransition();
  return <section className="ops-card p-5 space-y-3">
    <div><h2 className="text-base font-semibold">Rebuild the books from the records</h2>
      <p className="ops-note mt-1">Posts every invoice, payment, teacher payout and expense into the books again. Your records are not changed, and closed months stay as they are. It runs in short steps and can take a few minutes; keep this page open. If it stops, press it again.</p></div>
    <div className="flex flex-wrap items-center gap-2">
      {confirming ? <>
        <span className="text-sm">Rebuild now?</span>
        <button type="button" className="ops-button-secondary" onClick={() => setConfirming(false)} disabled={pending}>Cancel</button>
        <button type="button" className="ops-button-primary" disabled={pending} onClick={() => start(async () => {
          setError(""); setMessage("");
          // A step at a time: each request stays short, and a stopped run can be started again.
          let cursor: RebuildCursor | null = null;
          for (let steps = 0; steps < 200; steps++) {
            const result = await rebuildBooksStep(cursor);
            if (!result.ok) { setError(result.error); break; }
            if (result.done) { setMessage(result.message); break; }
            cursor = result.next; setProgress(result.progress);
          }
          setProgress(""); setConfirming(false);
          router.refresh();
        })}>{pending ? "Rebuilding… keep this page open" : "Yes, rebuild"}</button>
        {pending && progress && <span className="ops-note">{progress}</span>}
      </> : <button type="button" className="ops-button-primary" onClick={() => setConfirming(true)}>Rebuild the books</button>}
    </div>
    {error && <p role="alert" className="ops-error">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--success)]">{message}</p>}
  </section>;
}
