import { BillingActionForm } from "./BillingActionForm";
import { saveTeacherAccess } from "@/app/actions/teacher-access";

export function TeacherBillingAccessForm({ userId, keys, assignedIds, students }: { userId: string; keys: string[]; assignedIds: string[]; students: { id: string; name: string }[] }) {
  return <div className="border-t border-border pt-4"><h3 className="font-medium mb-3">Teacher billing access</h3><BillingActionForm action={saveTeacherAccess} label="Save billing access">
    <input type="hidden" name="userId" value={userId} />
    <label className="flex gap-2"><input type="checkbox" name="permissions" value="invoice.monthly.create" defaultChecked={keys.includes("invoice.monthly.create")} />Can issue monthly invoices for assigned students</label>
    <label className="flex gap-2"><input type="checkbox" name="permissions" value="invoice.misc.add" defaultChecked={keys.includes("invoice.misc.add")} />Can add miscellaneous charges</label>
    <p className="text-sm text-[var(--muted)]">Select assigned students. An assignment alone does not grant issuing access.</p>
    <div className="grid sm:grid-cols-2 gap-2">{students.map(s => <label key={s.id} className="flex gap-2 text-sm"><input type="checkbox" name="studentId" value={s.id} defaultChecked={assignedIds.includes(s.id)} />{s.name}</label>)}</div>
  </BillingActionForm></div>;
}
