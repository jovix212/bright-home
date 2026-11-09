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
type RebuildPhase =
  | { kind: "idle" }
  | { kind: "confirm" }
  | { kind: "running"; progress: string }
  | { kind: "done"; message: string }
  | { kind: "failed"; error: string };
const MAX_REBUILD_STEPS = 200;

export function RebuildBooks() {
  const router = useRouter();
  const [phase, setPhase] = useState<RebuildPhase>({ kind: "idle" });
  const run = async () => {
    setPhase({ kind: "running", progress: "" });
    // A step at a time: each request stays short, and a stopped run can be started again.
    let cursor: RebuildCursor | null = null;
    let next: RebuildPhase = { kind: "failed", error: "The rebuild stopped before it finished. Press Rebuild again to carry on from the start; nothing is lost." };
    try {
      for (let steps = 0; steps < MAX_REBUILD_STEPS; steps++) {
        const result = await rebuildBooksStep(cursor);
        if (!result.ok) { next = { kind: "failed", error: result.error }; break; }
        if (result.done) { next = { kind: "done", message: result.message }; break; }
        cursor = result.next; setPhase({ kind: "running", progress: result.progress });
      }
    } catch {
      next = { kind: "failed", error: "The connection dropped during the rebuild. Press Rebuild again; it carries on safely." };
    }
    setPhase(next);
    router.refresh();
  };
  const running = phase.kind === "running";
  return <section className="ops-card p-5 space-y-3">
    <div><h2 className="text-base font-semibold">Rebuild the books from the records</h2>
      <p className="ops-note mt-1">Posts every invoice, payment, teacher payout and expense into the books again. Your records are not changed, and closed months stay as they are. It runs in short steps and can take a few minutes; keep this page open. If it stops, press it again.</p></div>
    <div className="flex flex-wrap items-center gap-2">
      {phase.kind === "confirm" || running ? <>
        <span className="text-sm">Rebuild now?</span>
        <button type="button" className="ops-button-secondary" onClick={() => setPhase({ kind: "idle" })} disabled={running}>Cancel</button>
        <button type="button" className="ops-button-primary" disabled={running} onClick={run}>{running ? "Rebuilding… keep this page open" : "Yes, rebuild"}</button>
        {running && phase.progress && <span className="ops-note">{phase.progress}</span>}
      </> : <button type="button" className="ops-button-primary" onClick={() => setPhase({ kind: "confirm" })}>Rebuild the books</button>}
    </div>
    {phase.kind === "failed" && <p role="alert" className="ops-error">{phase.error}</p>}
    {phase.kind === "done" && <p role="status" className="text-sm text-[var(--success)]">{phase.message}</p>}
  </section>;
}
