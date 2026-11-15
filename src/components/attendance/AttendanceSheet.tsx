"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import type { ContextAction } from "@/lib/context-forms";
import { ATTENDANCE_STATUSES, ATTENDANCE_LABELS } from "@/lib/attendance";

type Row = { studentId: string; name: string; code: string | null; status: string; note: string; onRoster: boolean };

export function AttendanceSheet({ sessionId, rows, action, disabled, fromTeacherPage = false }: { sessionId: string; rows: Row[]; action: ContextAction<{ sessionId: string }>; disabled: boolean; fromTeacherPage?: boolean }) {
  const router = useRouter();
  const [marks, setMarks] = useState<Record<string, string>>(Object.fromEntries(rows.map(r => [r.studentId, r.status])));
  const [saved, setSaved] = useState(false);
  // On phones a note box stays folded until asked for, unless the student already has a note.
  const [notesOpen, setNotesOpen] = useState<Set<string>>(() => new Set(rows.filter(r => r.note).map(r => r.studentId)));
  const counts = ATTENDANCE_STATUSES.map(s => [s, Object.values(marks).filter(v => v === s).length] as const);
  const unmarked = rows.filter(r => !marks[r.studentId]).length;
  return <ContextActionForm action={action} submit={disabled ? "Class cancelled" : "Save attendance"} submitDisabled={disabled}
    onSuccess={() => { setSaved(true); router.refresh(); }}
    review={<div className="flex flex-wrap items-center gap-2 text-sm">{counts.map(([s, n]) => <span key={s} className="ops-pill" data-tone={s === "PRESENT" ? "success" : s === "ABSENT" ? "danger" : s === "LATE" ? "warning" : undefined}>{ATTENDANCE_LABELS[s]} {n}</span>)}{unmarked > 0 && <span className="ops-note">{unmarked} not marked</span>}{saved && <span role="status" className="text-sm text-brand-dark">Saved.</span>}</div>}>
    {() => <>
      <input type="hidden" name="sessionId" value={sessionId} />
      {fromTeacherPage && <input type="hidden" name="via" value="teacher" />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="ops-note">Tap a status for each student. Notes are optional.</p>
        <button type="button" className="ops-button-secondary" disabled={disabled} onClick={() => { setSaved(false); setMarks(m => Object.fromEntries(rows.map(r => [r.studentId, m[r.studentId] || "PRESENT"]))); }}>Mark everyone else present</button>
      </div>
      <ul className="ops-attendance-list">
        {rows.map(r => <li key={r.studentId} className="ops-attendance-row" data-note={notesOpen.has(r.studentId) ? "open" : "closed"}>
          <div className="min-w-0"><p className="truncate text-sm font-medium">{r.name}</p><p className="ops-note">{r.code}{!r.onRoster && " · no longer on roster"}</p></div>
          <fieldset className="ops-segmented" disabled={disabled}><legend className="sr-only">Attendance for {r.name}</legend>
            {ATTENDANCE_STATUSES.map(s => <label key={s} data-status={s}><input type="radio" name={`status:${r.studentId}`} value={s} checked={marks[r.studentId] === s} onChange={() => { setSaved(false); setMarks(m => ({ ...m, [r.studentId]: s })); }} /><span>{ATTENDANCE_LABELS[s]}</span></label>)}
          </fieldset>
          <button type="button" className="ops-link text-sm ops-note-toggle" disabled={disabled} onClick={() => setNotesOpen(open => new Set(open).add(r.studentId))}>+ Add a note</button>
          <input name={`note:${r.studentId}`} defaultValue={r.note} placeholder="Note" aria-label={`Note for ${r.name}`} className="ops-field ops-attendance-note" disabled={disabled} />
        </li>)}
        {!rows.length && <li className="ops-empty">No students on this class roster for this month.</li>}
      </ul>
      {/* Once a class is saved, changing a mark is logged; a short reason helps whoever reads it later. */}
      {rows.some(r => r.status) && rows.some(r => r.status && marks[r.studentId] !== r.status) && <label className="ops-label">Why are you changing a saved mark? (optional)
        <input name="changeReason" maxLength={300} placeholder="e.g. Student arrived after the register was taken" className="ops-field" disabled={disabled} />
      </label>}
    </>}
  </ContextActionForm>;
}
