"use client";

import { submitKeepingInput } from "@/components/form/useSavedAction";
import { useActionState, useState } from "react";
import { startTeacherAttendance, type TeacherAttendanceState } from "@/app/actions/teacher-attendance";

export function TeacherAttendanceForm() {
  const [state, action, pending] = useActionState<TeacherAttendanceState, FormData>(startTeacherAttendance, {});
  // Kept in state so a failed try doesn't wipe what the teacher typed.
  const [teacherId, setTeacherId] = useState(""), [phone, setPhone] = useState("");
  return <form action={action} onSubmit={submitKeepingInput(action, pending)} className="parent-lookup-form">
    <label className="ops-label">Teacher ID
      <input className="ops-field" name="teacherId" value={teacherId} onChange={e => setTeacherId(e.target.value)} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="e.g. T003" maxLength={12} required />
    </label>
    <label className="ops-label">Mobile number
      <input className="ops-field" name="phone" value={phone} onChange={e => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" placeholder="e.g. 012-345 6789" maxLength={40} required />
      <span className="ops-note">The number the centre has on your teacher record.</span>
    </label>
    {state.error && <p role="alert" className="ops-error">{state.error}</p>}
    <button className="ops-button-primary w-full" disabled={pending}>{pending ? "Checking…" : "Mark attendance"}</button>
  </form>;
}
