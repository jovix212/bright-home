"use client";
import { ActionForm } from "./ActionForm";
import { ContextActionForm } from "./ContextActionForm";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { savePayArrangement, savePayArrangementInPlace } from "@/app/actions/teachers";

type Recovery = { onSuccess: (result: { teacherId: string; effectiveMonth: string }) => void; onDirtyChange: (dirty: boolean) => void; onPendingChange: (pending: boolean) => void };
export function TeacherPayArrangementForm({ teacherId, month, recovery }: { teacherId: string; month: string; recovery?: Recovery }) {
  const fields = <>
    <input type="hidden" name="teacherId" value={teacherId} />
    {recovery && <><input type="hidden" name="effectiveMonth" value={month} /><p className="ops-note">Effective from {month}. Saved arrangements stay in history. Choose a later assignment month before opening this editor to change an existing arrangement.</p></>}
    <div className="ops-form-grid">
      {!recovery && <label className="ops-label">Effective month<MonthYearPicker label="Pay arrangement effective month" name="effectiveMonth" defaultValue={month} required /></label>}
      <label className="ops-label">Structure<select name="mode" className="ops-field" defaultValue={recovery ? "" : "COMMISSION"} required>{recovery && <option value="" disabled>Choose pay structure</option>}<option value="COMMISSION">Subject commission</option><option value="SALARY">Fixed monthly salary</option></select></label>
      <label className="ops-label">Monthly salary (RM, salary only)<input name="salary" type="number" min="0" step="0.01" defaultValue="0" className="ops-field" required /></label>
    </div>
    {recovery && <p className="ops-note">Commission is worked out each month from the teacher’s subject rules. Salary is a fixed monthly amount. Attendance and parent payments don’t change either.</p>}
  </>;
  return recovery ? <ContextActionForm action={savePayArrangementInPlace} editorLayout submit="Save pay arrangement" {...recovery}>{() => fields}</ContextActionForm> : <ActionForm action={savePayArrangement}>{fields}</ActionForm>;
}
