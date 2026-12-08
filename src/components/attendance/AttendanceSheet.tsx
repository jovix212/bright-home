"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import type { ContextAction } from "@/lib/context-forms";
import { ATTENDANCE_STATUSES, ATTENDANCE_LABELS } from "@/lib/attendance";

type Row = { studentId: string; name: string; code: string | null; status: string; note: string; onRoster: boolean };

export function AttendanceSheet({ sessionId, rows, action, disabled, fromTeacherPage = false, hidden = {}, extraFields, doneHref }: {
  sessionId: string; rows: Row[]; action: ContextAction<{ sessionId: string }>; disabled: boolean; fromTeacherPage?: boolean;
  /** Extra values the register sends when the class is recorded on its first save (teacher, class, date). */
  hidden?: Record<string, string>; extraFields?: ReactNode;
  /** Where to go after a successful save; the page there confirms it. Without it the sheet stays and says "Saved". */
  doneHref?: string;
}) {
  const router = useRouter();
  const [marks, setMarks] = useState<Record<string, string>>(Object.fromEntries(rows.map(r => [r.studentId, r.status])));
  const [saved, setSaved] = useState(false);
  // On phones a note box stays folded until asked for, unless the student already has a note.
  const [notesOpen, setNotesOpen] = useState<Set<string>>(() => new Set(rows.filter(r => r.note).map(r => r.studentId)));
  const counts = ATTENDANCE_STATUSES.map(s => [s, Object.values(marks).filter(v => v === s).length] as const);
  const unmarked = rows.filter(r => !marks[r.studentId]).length;
  return <ContextActionForm action={action} submit={disabled ? "Class cancelled" : "Save attendance"} submitDisabled={disabled}
    onSuccess={() => { if (doneHref) router.push(doneHref); else { setSaved(true); router.refresh(); } }}
    review={<div className="flex flex-wrap items-center gap-2 text-sm">{counts.map(([s, n]) => <span key={s} className="ops-pill" data-tone={s === "PRESENT" ? "success" : s === "ABSENT" ? "danger" : s === "LATE" ? "warning" : undefined}>{ATTENDANCE_LABELS[s]} {n}</span>)}{unmarked > 0 && <span className="ops-note">{unmarked} not marked</span>}{saved && <span role="status" className="text-sm text-brand-dark">Saved.</span>}</div>}>
    {() => <>
      <input type="hidden" name="sessionId" value={sessionId} />
      {fromTeacherPage && <input type="hidden" name="via" value="teacher" />}
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="ops-note">Tap Present or Absent for each student. Late and Excused are under “More”.</p>
        <button type="button" className="ops-button-secondary" disabled={disabled} onClick={() => { setSaved(false); setMarks(m => Object.fromEntries(rows.map(r => [r.studentId, m[r.studentId] || "PRESENT"]))); }}>Mark everyone else present</button>
      </div>
      <ul className="ops-attendance-list">
        {/* One line per student (Leo, 28 Nov: a class of 100 must not need long scrolling):
            name, Present / Absent, a small "More" for Late and Excused, and a note only when asked for. */}
        {rows.map(r => { const mark = marks[r.studentId] ?? ""; const pick = (status: string) => { setSaved(false); setMarks(m => ({ ...m, [r.studentId]: status })); };
          return <li key={r.studentId} className="ops-attendance-row ops-attendance-line" data-note={notesOpen.has(r.studentId) ? "open" : "closed"}>
          <p className="min-w-0 truncate text-sm"><span className="font-medium">{r.name}</span> <span className="ops-note">{r.code}{!r.onRoster && " · no longer on roster"}</span></p>
          <input type="hidden" name={`status:${r.studentId}`} value={mark} />
          <div className="ops-segmented ops-segmented-two" role="radiogroup" aria-label={`Attendance for ${r.name}`}>
            {(["PRESENT", "ABSENT"] as const).map(s => <button key={s} type="button" role="radio" aria-checked={mark === s} data-status={s} disabled={disabled} onClick={() => pick(s)}>{ATTENDANCE_LABELS[s]}</button>)}
          </div>
          <select className="ops-field ops-attendance-more" aria-label={`Late or excused for ${r.name}`} disabled={disabled} data-on={mark === "LATE" || mark === "EXCUSED" || undefined} value={mark === "LATE" || mark === "EXCUSED" ? mark : ""} onChange={e => e.target.value && pick(e.target.value)}>
            <option value="">More</option><option value="LATE">{ATTENDANCE_LABELS.LATE}</option><option value="EXCUSED">{ATTENDANCE_LABELS.EXCUSED}</option></select>
          <button type="button" className="ops-link text-xs ops-note-toggle" disabled={disabled} onClick={() => setNotesOpen(open => new Set(open).add(r.studentId))}>+ note</button>
          <input name={`note:${r.studentId}`} defaultValue={r.note} placeholder="Note" aria-label={`Note for ${r.name}`} className="ops-field ops-attendance-note" disabled={disabled} />
        </li>; })}
        {!rows.length && <li className="ops-empty">No students on this class roster for this month.</li>}
      </ul>
      {extraFields}
      {/* Once a class is saved, changing a mark is logged; a short reason helps whoever reads it later. */}
      {rows.some(r => r.status) && rows.some(r => r.status && marks[r.studentId] !== r.status) && <label className="ops-label">Why are you changing a saved mark? (optional)
        <input name="changeReason" maxLength={300} placeholder="e.g. Student arrived after the register was taken" className="ops-field" disabled={disabled} />
      </label>}
    </>}
  </ContextActionForm>;
}
