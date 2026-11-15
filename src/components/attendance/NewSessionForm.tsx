"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ContextActionForm } from "@/components/operations/ContextActionForm";
import { DatePicker } from "@/components/form/DatePicker";
import { FieldError } from "@/components/form/FieldError";
import type { ContextAction } from "@/lib/context-forms";
import { SESSION_KINDS, SESSION_KIND_LABELS } from "@/lib/attendance";

type Option = { teacherId: string; feePlanId: string; label: string; students: number };

export function NewSessionForm({ action, teachers, allTeachers = teachers, classes, ownTeacherId, today, sessionPath = "/attendance" }: {
  action: ContextAction<{ sessionId: string }>;
  teachers: { id: string; name: string }[];
  allTeachers?: { id: string; name: string }[];
  classes: Option[];
  ownTeacherId: string | null;
  today: string;
  /** Where the new class opens: the staff workspace, or the attendance-only teacher page. */
  sessionPath?: string;
}) {
  const router = useRouter();
  const [teacherId, setTeacherId] = useState(ownTeacherId ?? teachers[0]?.id ?? "");
  const [replacement, setReplacement] = useState(false);
  const options = classes.filter(c => c.teacherId === teacherId);
  return <ContextActionForm action={action} submit="Create class and mark attendance" onSuccess={({ sessionId }) => router.push(`${sessionPath}/${sessionId}`)}>
    {state => {
      const e = state.status === "error" ? state.fieldErrors ?? {} : {};
      return <>
        {sessionPath !== "/attendance" && <input type="hidden" name="via" value="teacher" />}
        {!ownTeacherId && <div><label className="ops-field-label" htmlFor="session-teacher">Class teacher</label>
          <select id="session-teacher" name="teacherId" className="ops-field" value={teacherId} onChange={ev => setTeacherId(ev.target.value)}>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select><FieldError error={e.teacherId} /></div>}
        <div><label className="ops-field-label" htmlFor="session-class">Class</label>
          <select id="session-class" name="feePlanId" className="ops-field" key={teacherId}>{options.length ? options.map(o => <option key={o.feePlanId} value={o.feePlanId}>{o.label} · {o.students} {o.students === 1 ? "student" : "students"}</option>) : <option value="">No assigned classes this month</option>}</select><FieldError error={e.feePlanId} /></div>
        <div className="ops-form-grid">
          <div><span className="ops-field-label">Date</span><DatePicker label="Class date" name="date" defaultValue={today} required /><FieldError error={e.date} /></div>
          <div><label className="ops-field-label" htmlFor="session-time">Start time (optional)</label><input id="session-time" name="startTime" type="time" className="ops-field" /><FieldError error={e.startTime} /></div>
        </div>
        <div><label className="ops-field-label" htmlFor="session-kind">Type</label>
          <select id="session-kind" name="kind" className="ops-field" defaultValue="REGULAR">{SESSION_KINDS.filter(k => k !== "REPLACEMENT").map(k => <option key={k} value={k}>{SESSION_KIND_LABELS[k]}</option>)}</select></div>
        {!ownTeacherId && <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={replacement} onChange={ev => setReplacement(ev.target.checked)} />Taught by a replacement teacher</label>
          {replacement && <div><label className="ops-field-label" htmlFor="session-taught">Replacement teacher</label>
            <select id="session-taught" name="taughtById" className="ops-field" defaultValue="">{[<option key="" value="" disabled>Choose a teacher</option>, ...allTeachers.filter(t => t.id !== teacherId).map(t => <option key={t.id} value={t.id}>{t.name}</option>)]}</select>
            <p className="ops-note mt-1">Recorded for the teacher statement and reports. Pay is not changed automatically.</p></div>}
        </div>}
        <div><label className="ops-field-label" htmlFor="session-note">Note (optional)</label><input id="session-note" name="note" className="ops-field" placeholder="e.g. Moved from Tuesday because of public holiday" /></div>
      </>;
    }}
  </ContextActionForm>;
}
