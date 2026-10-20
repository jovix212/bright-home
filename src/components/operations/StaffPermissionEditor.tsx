"use client";
import { useState } from "react";
import { updateRolePermissions } from "@/app/actions/users";
import { SubmitButton } from "@/components/form/SubmitButton";
import { normaliseStaffPermissions, TEACHER_MANAGEMENT_KEYS } from "@/lib/permission-registry";
type Permission = { key: string; label: string; description: string | null; category: string };
const labels: Record<string, string> = { students: "Students & progression", invoicing: "Billing & student payments", teachers: "Teachers & pay", expenses: "Expenses", outreach: "Outreach", reports: "Reports & exports", settings: "Subject fees & settings" };
export function StaffPermissionEditor({ permissions, granted }: { permissions: Permission[]; granted: string[] }) {
  const [keys, setKeys] = useState(granted);
  const categories = [...new Set(permissions.map(p => p.category))].sort((a, b) => Object.keys(labels).indexOf(a) - Object.keys(labels).indexOf(b));
  function change(next: string[]) { setKeys(normaliseStaffPermissions(next)); }
  return <form action={updateRolePermissions} className="space-y-4">
    {keys.map(key => <input type="hidden" name="permissions" value={key} key={key} />)}
    <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,420px),1fr))" }}>{categories.map(category => { const group = permissions.filter(p => p.category === category); const count = group.filter(p => keys.includes(p.key)).length;
      return <fieldset key={category} className="ops-card p-5 space-y-4"><legend className="sr-only">{labels[category] ?? category}</legend><div className="flex justify-between gap-3 items-start"><div><h3 className="font-semibold text-sm">{labels[category] ?? category}</h3><p className="ops-note mt-1">{count} of {group.length} allowed</p></div><button className="ops-link text-xs shrink-0 whitespace-nowrap" type="button" onClick={() => change(count === group.length ? keys.filter(k => !group.some(p => p.key === k)) : [...new Set([...keys, ...group.map(p => p.key)])])}>{count === group.length ? "Clear" : "Allow all"}</button></div>
        {group.map(p => <label key={p.key} className="flex items-start gap-3 text-sm cursor-pointer"><input type="checkbox" className="mt-1 shrink-0" checked={keys.includes(p.key)} onChange={e => { let next = e.target.checked ? [...keys, p.key] : keys.filter(k => k !== p.key); if (!e.target.checked && p.key === "teacher.view") next = next.filter(k => !TEACHER_MANAGEMENT_KEYS.includes(k)); change(next); }} /><span><span className="font-medium">{p.label}</span><span className="ops-note block mt-1">{p.description}</span></span></label>)}
      </fieldset>;
    })}</div><p className="ops-note">Teacher management actions require “View Teachers”. Selecting an action includes that access. Report access and export access remain separate.</p><SubmitButton>Save staff permissions</SubmitButton>
  </form>;
}
