"use client";
import { TeacherSubjectFields } from "./TeacherSubjectFields";
import { useState } from "react";
import { ActionForm } from "./ActionForm";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { saveTeacher } from "@/app/actions/teachers";
import { signInName } from "@/lib/teacher-code";
export function TeacherProfileForm({ month, subjects = [], selectedSubjects = [], canManageLogin = false, existingAccount, teacher }: { month: string; subjects?: { id: string; name: string; code: string }[]; selectedSubjects?: string[]; canManageLogin?: boolean; existingAccount?: { id: string; name: string; email: string }; teacher?: { id: string; name: string; startMonth: string; endMonth: string | null; notes: string | null; phone: string | null } }) {
  const [mode, setMode] = useState("COMMISSION");
  const [enableLogin, setEnableLogin] = useState(false);
  return <ActionForm action={saveTeacher} submit={teacher ? "Save teacher details" : existingAccount ? "Complete teacher setup" : "Add teacher"}>
    <input type="hidden" name="id" value={teacher?.id ?? ""} />
    <input type="hidden" name="reportMonth" value={month} />
    {existingAccount && <><input type="hidden" name="existingAccountId" value={existingAccount.id} /><p className="ops-note">Complete teaching and pay details for {existingAccount.name}. Their existing sign-in ({signInName(existingAccount.email)}) will be retained.</p></>}
    <div className="ops-form-grid">
      <label className="ops-label">Teacher name<input className="ops-field" name="name" required maxLength={120} defaultValue={teacher?.name ?? existingAccount?.name} readOnly={Boolean(existingAccount)} /></label>
      <label className="ops-label">Mobile number (optional)<input className="ops-field" name="phone" type="tel" inputMode="tel" autoComplete="off" maxLength={40} placeholder="e.g. 012-345 6789" defaultValue={teacher?.phone ?? ""} /><span className="ops-note">With the Teacher ID, this lets the teacher mark attendance without a password.</span></label>
    </div>
    <div className="ops-form-grid">
      <label className="ops-label">First teaching month<MonthYearPicker label="First teaching month" name="startMonth" defaultValue={teacher?.startMonth ?? month} required /></label>
      <label className="ops-label">First inactive month (optional)<MonthYearPicker label="First inactive month" name="endMonth" defaultValue={teacher?.endMonth ?? ""} /></label>
      {!teacher && <><label className="ops-label">Pay structure<select className="ops-field" name="mode" value={mode} onChange={e => setMode(e.target.value)}><option value="COMMISSION">Subject commission</option><option value="SALARY">Fixed monthly salary</option></select></label>{mode === "SALARY" ? <label className="ops-label">Monthly salary (RM)<input name="salary" type="number" min="0" step="0.01" required className="ops-field" /></label> : <input type="hidden" name="salary" value="0" />}</>}
    </div>
    <input type="hidden" name="subjectsPresent" value="yes" /><TeacherSubjectFields subjects={subjects} selected={selectedSubjects} />
    <label className="ops-label">Internal notes<textarea name="notes" rows={2} className="ops-field" maxLength={1000} defaultValue={teacher?.notes ?? ""} /></label>
    {!teacher && !existingAccount && canManageLogin && <fieldset className="border-t border-border pt-4 space-y-4"><legend className="text-sm font-medium">Sign-in access</legend><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="enableLogin" value="yes" checked={enableLogin} onChange={e => setEnableLogin(e.target.checked)} className="mt-1" />Allow this teacher to sign in</label><p className="ops-note">Optional. The teacher gets a Teacher ID when you save, and signs in with that ID and the password below. They see only their own classes, students and pay. Invoice access is granted separately.</p>{enableLogin && <div className="ops-form-grid"><label className="ops-label">Password<input type="password" name="password" className="ops-field" autoComplete="new-password" minLength={10} maxLength={200} required /></label><label className="ops-label">Email (optional)<input type="email" name="email" className="ops-field" autoComplete="off" /><span className="ops-note">If filled in, the teacher can sign in with this email as well.</span></label></div>}</fieldset>}
  </ActionForm>;
}
