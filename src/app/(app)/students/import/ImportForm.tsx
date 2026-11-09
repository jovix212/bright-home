"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import type { ImportPreview } from "@/app/actions/student-import";
import { statusLabel } from "@/lib/student-lifecycle";

type Action = (prev: ImportPreview, form: FormData) => Promise<ImportPreview>;

export function ImportForm({ preview, commit }: { preview: Action; commit: Action }) {
  const [previewState, runPreview, previewing] = useActionState(preview, { status: "idle" });
  const [commitState, runCommit, committing] = useActionState(commit, { status: "idle" });
  const [filter, setFilter] = useState<"all" | "issues">("issues");
  // Which button ran last decides the message shown, so a second file can be previewed and imported after an import.
  const [lastRun, setLastRun] = useState<"preview" | "commit">("preview");
  const state = lastRun === "commit" ? commitState : previewState;
  const imported = lastRun === "commit" && commitState.status === "done";
  const rows = previewState.rows ?? [];
  const shown = filter === "issues" ? rows.filter(r => r.errors.length || r.duplicate || r.warnings.length) : rows;
  const busy = previewing || committing;
  return <form className="space-y-5" onSubmit={e => e.preventDefault()}>
    <section className="ops-card p-5 space-y-4">
      <div className="ops-import-steps">
        <div><span className="ops-step-number">1</span><div><p className="font-medium">Download the template</p><p className="ops-note">Fill one row per student. Keep the column names.</p><a className="ops-link text-sm" href="/api/students/import-template">Download Excel template</a></div></div>
        <div><span className="ops-step-number">2</span><div><p className="font-medium">Choose the filled file</p><p className="ops-note">Up to 2,000 rows per file.</p><input type="file" name="file" accept=".xlsx,.xls,.csv" required className="mt-2 block w-full text-sm" onChange={() => setFilter("issues")} /></div></div>
        <div><span className="ops-step-number">3</span><div><p className="font-medium">Preview, then import</p><p className="ops-note">Nothing is saved until you press Import. Rows with problems or likely duplicates are skipped.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="ops-button-secondary" disabled={busy} onClick={e => { const f = new FormData(e.currentTarget.form!); setLastRun("preview"); startTransition(() => runPreview(f)); }}>{previewing ? "Checking…" : "Preview file"}</button>
            {previewState.status === "preview" && (previewState.counts?.ready ?? 0) > 0 && !imported &&
              <button type="button" className="ops-button-primary" disabled={busy} onClick={e => { const f = new FormData(e.currentTarget.form!); f.set("fingerprint", previewState.fingerprint ?? ""); setLastRun("commit"); startTransition(() => runCommit(f)); }}>{committing ? "Importing…" : `Import ${previewState.counts!.ready} student${previewState.counts!.ready === 1 ? "" : "s"}`}</button>}
          </div></div></div>
      </div>
      {state.status === "error" && <p role="alert" className="ops-error">{state.message}</p>}
      {imported && <div className="ops-banner" data-tone="info"><span className="ops-pill" data-tone="success">Done</span><span className="flex-1">{commitState.message}</span><Link className="ops-link" href="/students?status=current">Open students</Link></div>}
    </section>
    {previewState.status === "preview" && <section className="ops-card overflow-hidden">
      <div className="ops-card-title"><span>Preview · {rows.length} rows</span>
        <span className="flex flex-wrap items-center gap-2 text-sm font-normal">
          <span className="ops-pill" data-tone="success">{previewState.counts?.ready} ready</span>
          <span className="ops-pill" data-tone="warning">{previewState.counts?.duplicates} likely duplicates</span>
          <span className="ops-pill" data-tone="danger">{previewState.counts?.errors} with errors</span>
          <span className="ops-tabs"><button type="button" className="ops-tab" aria-current={filter === "issues" ? "page" : undefined} onClick={() => setFilter("issues")}>Rows needing attention</button><button type="button" className="ops-tab" aria-current={filter === "all" ? "page" : undefined} onClick={() => setFilter("all")}>All rows</button></span>
        </span></div>
      <div className="ops-scroll"><table className="ops-table ops-table-stack"><thead><tr><th>Row</th><th>Student</th><th>Born · level</th><th>Parent</th><th>Status</th><th>Check</th></tr></thead><tbody>
        {shown.slice(0, 500).map(r => <tr key={r.line}><td className="tabular-nums">{r.line}</td><td className="font-medium">{r.name || "—"}</td><td>{r.birthYear ?? "—"}<span className="block ops-note">{r.schoolLevel}</span></td>
          <td>{r.parentName}<span className="block ops-note">{r.parentPhone}</span></td><td>{statusLabel(r.status)}</td>
          <td>{r.errors.length ? <span className="text-sm text-danger">{r.errors.join("; ")}</span> : r.duplicate ? <span className="text-sm text-warning">Already registered as {r.duplicate}</span> : <span className="ops-pill" data-tone="success">Ready</span>}
            {r.warnings.length > 0 && <span className="block ops-note">{r.warnings.join("; ")}</span>}</td></tr>)}
        {!shown.length && <tr><td colSpan={6} className="ops-empty">Every row is ready to import.</td></tr>}
      </tbody></table></div>
    </section>}
  </form>;
}
