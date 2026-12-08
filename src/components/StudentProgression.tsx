"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MonthYearPicker } from "./form/DatePicker";
import { previewYearProgression, confirmYearProgression } from "@/app/actions/student-progression";
import type { ProgressionPreview } from "@/lib/student-progression";
import { formatRM } from "@/lib/format";
export function StudentProgression({ studentId, month }: { studentId: string; month: string }) {
  const [open, setOpen] = useState(false), [effectiveMonth, setMonth] = useState(`${Number(month.slice(0, 4)) + 1}-01`);
  const [preview, setPreview] = useState<ProgressionPreview | null>(null), [message, setMessage] = useState(""), [error, setError] = useState("");
  const [pending, startTransition] = useTransition(); const router = useRouter();
  return <div className="border-t border-border px-5 py-4"><button className="ops-button-secondary" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Move up to next form (e.g. Form 1 → Form 2)</button>
    {open && <div className="pt-4 space-y-4"><div><h3 className="font-medium text-sm">Move this student up one form for the new school year</h3><p className="ops-note mt-1">Each subject moves to the next form’s price from the month you choose (usually January). Press Preview to see the new prices and teachers before confirming. Earlier months and invoices stay as they were, and a teacher who also teaches the next form keeps the student.</p></div>
      <div className="flex flex-wrap items-end gap-3"><label className="ops-label">New form starts<MonthYearPicker label="Progression effective month" value={effectiveMonth} onChange={value => { setMonth(value); setPreview(null); setMessage(""); setError(""); }} required /></label><button type="button" className="ops-button-secondary" disabled={pending || !effectiveMonth} onClick={() => startTransition(async () => { setMessage(""); setError(""); const result = await previewYearProgression({ studentId, effectiveMonth }); if (result.error) setError(result.error); setPreview(result.preview ?? null); })}>{pending ? "Checking…" : "Preview changes"}</button></div>
      {preview && <><div className="ops-scroll"><table className="ops-table min-w-[540px] ops-table-stack"><thead><tr><th>Subject</th><th>Current form</th><th>New form</th><th>New fee / month</th><th>Teacher</th></tr></thead><tbody>{preview.rows.map(row => <tr key={row.enrollmentId}><td title={row.subject}>{row.code}</td><td>{row.from}</td><td>{row.to ?? "Review needed"}</td><td>{row.fee === null ? "Price missing" : formatRM(row.fee)}</td><td>{row.teacher}</td></tr>)}</tbody></table></div>{preview.issues.length > 0 ? <div role="alert" className="ops-error space-y-1">{preview.issues.map(issue => <p key={issue}>{issue}</p>)}</div> : <><p className="ops-note">{preview.rows.length} subject{preview.rows.length === 1 ? "" : "s"} will move from {effectiveMonth}. Any teacher needing reassignment is shown above. Review before confirming.</p><button type="button" className="ops-button-secondary bg-[var(--brand-soft)] font-medium" disabled={pending} onClick={() => startTransition(async () => { setError(""); const result = await confirmYearProgression({ studentId, effectiveMonth, fingerprint: preview.fingerprint }); if (result.error) setError(result.error); else { setMessage(`${result.count} subjects advanced from ${effectiveMonth}.`); setPreview(null); router.refresh(); } })}>{pending ? "Saving…" : `Confirm advancement · ${preview.rows.length} subjects`}</button></>}</>}
      {error && <p role="alert" className="ops-error">{error}</p>}{message && <p role="status" className="text-sm text-[var(--brand-dark)]">{message}</p>}
    </div>}
  </div>;
}
