import { saveTeacherLogin } from "@/app/actions/teachers";
import { ActionForm } from "./ActionForm";

export function TeacherLoginForm({ teacherId, account }: { teacherId: string; account: { email: string; active: boolean } | null }) {
  return <ActionForm action={saveTeacherLogin} submit={account ? "Save sign-in access" : "Enable teacher sign-in"}>
    <input type="hidden" name="teacherId" value={teacherId} />
    <p className="ops-note">{account ? "Sign-in details for this teacher. Their name is managed in Teacher details." : "This teacher has no sign-in access. Create it here when needed; teaching and earnings work without a login."}</p>
    <div className="ops-form-grid">
      <label className="ops-label">Sign-in email<input className="ops-field" name="email" type="email" autoComplete="off" defaultValue={account?.email} required /></label>
      <label className="ops-label">{account ? "New password (leave blank to keep)" : "Initial password"}<input className="ops-field" name="password" type="password" minLength={10} maxLength={200} autoComplete="new-password" required={!account} /></label>
      <label className="ops-label">Sign-in access<select name="active" className="ops-field" defaultValue={String(account?.active ?? true)}><option value="true">Allowed</option><option value="false">Blocked</option></select><span className="ops-note">Blocking sign-in keeps teaching history and earnings. To end teaching, set the first inactive month in Teacher details.</span></label>
    </div>
  </ActionForm>;
}
