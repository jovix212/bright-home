"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ContextEditor } from "@/components/operations/ContextEditor";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import { DatePicker, MonthYearPicker } from "@/components/form/DatePicker";
import { FieldError } from "@/components/form/FieldError";
import type { ContextAction } from "@/lib/context-forms";
import { NOT_YET_ATTENDED_STATUSES, STUDENT_STATUSES, STATUS_LABELS, STATUS_TONES, isCurrentStatus, studentMoveProblem, type StudentStatus } from "@/lib/student-lifecycle";

export function StatusPill({ status }: { status: string }) {
  const known = (STUDENT_STATUSES as readonly string[]).includes(status);
  return <span className="ops-pill" data-tone={known ? STATUS_TONES[status as StudentStatus] : undefined}>{known ? STATUS_LABELS[status as StudentStatus] : status}</span>;
}

export function ChangeStatusButton({ studentId, status, today, nextMonth, currentSubjects, attended, action }: {
  studentId: string; status: string; today: string; nextMonth: string; currentSubjects: number;
  /** Has a class marked Present or Late: "New" and "Registered, never attended" no longer fit. */
  attended: boolean;
  action: ContextAction<{ studentId: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [to, setTo] = useState<string>(isCurrentStatus(status) ? "TEMPORARY_STOP" : "ACTIVE");
  const [endSubjects, setEndSubjects] = useState(true);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const leaving = !isCurrentStatus(to);
  return <>
    <button ref={trigger} type="button" className="ops-button-secondary" onClick={() => { setDirty(false); setOpen(true); }}>
      {isCurrentStatus(status) ? "Change status" : "Resume or change status"}
    </button>
    <ContextEditor open={open} title="Change student status" description="Status history is kept permanently. The student record is never deleted."
      dirty={dirty} pending={pending} returnFocus={trigger} onRequestClose={() => setOpen(false)}>
      <ContextActionForm action={action} editorLayout submit="Save status" onDirtyChange={setDirty} onPendingChange={setPending}
        onSuccess={() => { setOpen(false); router.refresh(); }}>
        {state => {
          const errors = state.status === "error" ? state.fieldErrors ?? {} : {};
          return <>
            <input type="hidden" name="id" value={studentId} />
            <p className="text-sm">Current status: <StatusPill status={status} /></p>
            <fieldset className="space-y-2">
              <legend className="ops-field-label">New status</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {STUDENT_STATUSES.filter(s => !studentMoveProblem(status, s, attended)).map(s => <label key={s} className="ops-choice">
                  <input type="radio" name="toStatus" value={s} checked={to === s} onChange={() => setTo(s)} />{STATUS_LABELS[s]}
                </label>)}
              </div>
              {attended && <p className="ops-note">{NOT_YET_ATTENDED_STATUSES.filter(s => s !== status).map(s => `“${STATUS_LABELS[s]}”`).join(" and ")} {NOT_YET_ATTENDED_STATUSES.filter(s => s !== status).length === 1 ? "isn’t" : "aren’t"} offered: this student has attended classes.</p>}
              <FieldError error={errors.toStatus} />
            </fieldset>
            <div><span className="ops-field-label">Effective date</span><DatePicker label="Effective date" name="effectiveDate" defaultValue={today} required /><FieldError error={errors.effectiveDate} /></div>
            <div><label className="ops-field-label" htmlFor="status-reason">Reason {leaving ? "" : "(optional)"}</label>
              <textarea id="status-reason" name="reason" rows={3} className="ops-field" placeholder={leaving ? "e.g. Moving to another state, exam break, finished SPM" : "e.g. Back after school holidays"} />
              <FieldError error={errors.reason} /></div>
            {leaving && currentSubjects > 0 && <div className="rounded-lg border border-border p-3 space-y-3">
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="endSubjects" value="yes" checked={endSubjects} onChange={e => setEndSubjects(e.target.checked)} className="mt-1" />
                <span>End {currentSubjects} current subject{currentSubjects === 1 ? "" : "s"} and teacher assignments<span className="block ops-note">Removes the student from later rosters, billing and teacher headcounts. Past months are unchanged.</span></span></label>
              {endSubjects && <div><span className="ops-field-label">First month not billed</span><MonthYearPicker label="First month not billed" name="stopMonth" defaultValue={nextMonth} required /><FieldError error={errors.stopMonth} /></div>}
            </div>}
            {!leaving && !isCurrentStatus(status) && <p className="ops-note">Resuming keeps the same student record and history. Add subjects and teachers again on the Subjects tab.</p>}
          </>;
        }}
      </ContextActionForm>
    </ContextEditor>
  </>;
}
