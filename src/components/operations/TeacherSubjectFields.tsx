"use client";
import { useState } from "react";
export function TeacherSubjectFields({ subjects, selected = [], keepExisting = false }: { subjects: { id: string; name: string; code: string }[]; selected?: string[]; keepExisting?: boolean }) {
  const [query, setQuery] = useState("");
  const [ids, setIds] = useState(selected);
  const filtered = subjects.filter(s => `${s.name} ${s.code}`.toLowerCase().includes(query.toLowerCase()));
  return <fieldset className="space-y-3"><legend className="font-medium text-sm">Teaching subjects</legend>
    {ids.map(id => <input key={id} type="hidden" name="subjectId" value={id} />)}
    <p className="ops-note">Choose the subjects this teacher can teach. Pay rules and student assignments use these tags; previous records stay intact.</p>
    {subjects.length > 8 && <input className="ops-field max-w-sm" aria-label="Find teaching subjects" placeholder="Search name or code" value={query} onChange={e => setQuery(e.target.value)} />}
    <div className="flex flex-wrap gap-2">{filtered.map(s => <label key={s.id} className={`inline-flex max-w-full min-w-0 items-center gap-2 px-3 py-2 border rounded-lg text-sm cursor-pointer ${ids.includes(s.id) ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-border"}`}><input type="checkbox" checked={ids.includes(s.id)} disabled={keepExisting && selected.includes(s.id)} onChange={e => setIds(prev => e.target.checked ? [...prev, s.id] : prev.filter(id => id !== s.id))} /><strong className="max-w-32 break-all" title={s.code}>{s.code}</strong><span className="min-w-0 break-words">{s.name}</span></label>)}</div>
    {!subjects.length && <p className="ops-note">Add subjects in Subject fees first.</p>}
    <p className="ops-note">{ids.length} subject{ids.length === 1 ? "" : "s"} selected</p>
  </fieldset>;
}
