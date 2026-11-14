import { saveTeacherLogin } from "@/app/actions/teachers";
import { isTeacherIdEmail } from "@/lib/teacher-code";
import { ActionForm } from "./ActionForm";

export function TeacherLoginForm({ teacherId, teacherCode, account }: { teacherId: string; teacherCode: string | null; account: { email: string; active: boolean } | null }) {
  const email = account && !isTeacherIdEmail(account.email) ? account.email : "";
  return <ActionForm action={saveTeacherLogin} submit={account ? "Save sign-in access" : "Enable teacher sign-in"}>
    <input type="hidden" name="teacherId" value={teacherId} />
    <p className="ops-note">{account ? "Sign-in details for this teacher. Their name is managed in Teacher details." : teacherCode ? `This teacher cannot sign in yet. Set a password and they can sign in with Teacher ID ${teacherCode}. Teaching and earnings work without a sign-in.` : "This teacher cannot sign in yet. Create the sign-in here when needed; teaching and earnings work without one."}</p>
    <div className="ops-form-grid">
      {teacherCode && <label className="ops-label">Teacher ID<input className="ops-field" value={teacherCode} readOnly aria-readonly="true" tabIndex={-1} /><span className="ops-note">Given automatically. It cannot be changed.</span></label>}
      <label className="ops-label">{account ? "New password (leave blank to keep)" : "Password"}<input className="ops-field" name="password" type="password" minLength={10} maxLength={200} autoComplete="new-password" required={!account} /></label>
      <label className="ops-label">{teacherCode ? "Email (optional)" : "Sign-in email"}<input className="ops-field" name="email" type="email" autoComplete="off" defaultValue={email} required={!teacherCode} />{teacherCode && <span className="ops-note">If filled in, the teacher can sign in with this email as well.</span>}</label>
      <label className="ops-label">Sign-in access<select name="active" className="ops-field" defaultValue={String(account?.active ?? true)}><option value="true">Allowed</option><option value="false">Blocked</option></select><span className="ops-note">Blocking sign-in keeps teaching history and earnings. To end teaching, set the first inactive month in Teacher details.</span></label>
    </div>
  </ActionForm>;
}
