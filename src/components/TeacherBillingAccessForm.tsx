"use client";
import { useState } from "react";
import { BillingActionForm } from "./BillingActionForm";
import { saveTeacherAccess } from "@/app/actions/teacher-access";

export function TeacherBillingAccessForm({ userId, keys, assignedIds, students }: { userId: string; keys: string[]; assignedIds: string[]; students: { id: string; name: string }[] }) {
  const [issuing, setIssuing] = useState(keys.includes("invoice.monthly.create"));
  const [misc, setMisc] = useState(keys.includes("invoice.misc.add"));
  const [unpaid, setUnpaid] = useState(keys.includes("student.outstanding.view"));
  const [selected, setSelected] = useState(new Set(assignedIds));
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const matching = students.filter(s => s.name.toLowerCase().includes(query.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(matching.length / 50)), safePage = Math.min(page, pages);
  const visible = matching.slice((safePage - 1) * 50, safePage * 50);
  const allMatching = matching.length > 0 && matching.every(s => selected.has(s.id));
  return <div className="border-t border-border pt-5 space-y-3"><h3 className="font-medium">Invoice permissions</h3><p className="ops-note">Teaching assignments determine workload and earnings. These permissions separately control which students this teacher may bill.</p><BillingActionForm action={saveTeacherAccess} label="Save invoice permissions">
    <input type="hidden" name="userId" value={userId} />
    <label className="flex gap-2 text-sm"><input type="checkbox" name="permissions" value="invoice.monthly.create" checked={issuing} onChange={e => { setIssuing(e.target.checked); if (!e.target.checked) setMisc(false); }} />Can issue monthly invoices for the students selected below</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" name="permissions" value="invoice.misc.add" checked={misc && issuing} disabled={!issuing} onChange={e => setMisc(e.target.checked)} />Can add miscellaneous charges when issuing invoices</label>
    <label className="flex gap-2 text-sm"><input type="checkbox" name="permissions" value="student.outstanding.view" checked={unpaid} onChange={e => setUnpaid(e.target.checked)} />Can see which months are unpaid for the students they teach (to remind parents)</label>
    {[...selected].map(id => <input key={id} type="hidden" name="studentId" value={id} />)}
    <div className="flex flex-wrap items-end gap-3"><label className="ops-label flex-1" style={{ minWidth: "min(100%, 220px)" }}>Find students<input type="search" className="ops-field" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} placeholder="Search by student name" /></label><button type="button" className="ops-button-secondary" disabled={!matching.length} onClick={() => setSelected(old => { const next = new Set(old); matching.forEach(s => allMatching ? next.delete(s.id) : next.add(s.id)); return next; })}>{allMatching ? "Deselect" : "Select"} all {matching.length} matching</button><button type="button" className="ops-button-secondary" disabled={!selected.size} onClick={() => setSelected(new Set())}>Clear selection</button></div>
    <p className="ops-note">{selected.size} students allowed for billing · {matching.length} match the search. Selection is kept across pages.</p>
    <div className="ops-filter-grid max-h-80 overflow-y-auto rounded-lg border border-border p-3">{visible.map(s => <label key={s.id} className="flex items-start gap-2 text-sm"><input type="checkbox" checked={selected.has(s.id)} onChange={e => setSelected(old => { const next = new Set(old); if (e.target.checked) next.add(s.id); else next.delete(s.id); return next; })} />{s.name}</label>)}{!visible.length && <p className="ops-note">No matching students.</p>}</div>
    {pages > 1 && <div className="flex flex-wrap items-center justify-between gap-2"><span className="ops-note">Page {safePage} of {pages}</span><div className="flex gap-2"><button type="button" className="ops-button-secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</button><button type="button" className="ops-button-secondary" disabled={safePage >= pages} onClick={() => setPage(safePage + 1)}>Next</button></div></div>}
  </BillingActionForm></div>;
}
