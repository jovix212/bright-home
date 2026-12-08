"use client";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { assignStudentSubjects } from "@/app/actions/enrolments";
import { effectiveRate } from "@/lib/tuition-calculation";
import { formatRM } from "@/lib/format";
import { sharedSubjectNames, subjectLabel } from "@/lib/subject-names";

export type StudentSubjectPlan = { id: string; subjectId: string; subject: { name: string; code: string }; level: string; mode: string; rates: { amount: number; effectiveMonth: string }[] };
export function StudentSubjectPicker({ studentId, plans, month, existing, active, onSaved, onPendingChange, externalLinks = false }: { studentId: string; plans: StudentSubjectPlan[]; month: string; existing: { subjectId: string; startMonth: string; endMonth: string | null }[]; active: boolean; onSaved?: () => void; onPendingChange?: (pending: boolean) => void; externalLinks?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState("");
  const [startMonth, setStartMonth] = useState(month);
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  useEffect(() => { onPendingChange?.(pending); }, [pending, onPendingChange]);
  const levels = [...new Set(plans.map(p => p.level))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const visible = plans.filter(p => p.level === level);
  // Same-named subjects show their code; a subject with two fees for one form is flagged
  // instead of appearing as two identical rows.
  const shared = sharedSubjectNames(visible.map(p => ({ id: p.subjectId, name: p.subject.name })));
  const twoFees = new Set(visible.filter(p => visible.some(o => o.id !== p.id && o.subjectId === p.subjectId)).map(p => p.id));
  const total = plans.filter(p => chosen.includes(p.id)).reduce((sum, p) => sum + (effectiveRate(p.rates, startMonth)?.amount ?? 0), 0);
  function save() { onPendingChange?.(true); startTransition(async () => {
    setError(""); const result = await assignStudentSubjects({ studentId, startMonth, planIds: chosen });
    if (result.error) setError(result.error); else { setChosen([]); setOpen(false); onSaved?.(); router.refresh(); }
  }); }
  return <div>
    <button type="button" disabled={!active} onClick={() => { setOpen(!open); setError(""); }} className="rounded-lg bg-brand text-white px-4 py-2 text-sm font-medium disabled:opacity-40">{open ? "Close subject selection" : "+ Assign subjects"}</button>
    {!active && <span className="text-xs text-muted ml-3">Reactivate to add subjects.</span>}
    {open && <div className="mt-4 rounded-lg border border-border-strong bg-surface-soft p-4 space-y-4">
      <div className="grid sm:grid-cols-2 gap-4"><label className="text-xs font-medium text-muted">Student’s school level<select aria-label="Student school level" value={level} onChange={e => { setLevel(e.target.value); setChosen([]); }} disabled={pending} className="block w-full mt-1 border border-border-strong rounded-lg bg-surface p-2 text-sm text-foreground"><option value="">Choose level</option>{levels.map(l => <option key={l}>{l}</option>)}</select></label><label className="text-xs font-medium text-muted">Bill from<MonthYearPicker label="Subjects start" value={startMonth} required disabled={pending} onChange={value => { setStartMonth(value); setChosen([]); }} className="w-full mt-1" /></label></div>
      {error && <p role="alert" className="text-danger text-sm">{error}</p>}
      {level ? <div className="divide-y divide-border rounded-lg bg-surface border border-border">{visible.map(p => {
        const rate = effectiveRate(p.rates, startMonth);
        const enrolled = existing.some(e => e.subjectId === p.subjectId && (!e.endMonth || e.endMonth > startMonth));
        const disabled = enrolled || !rate || pending;
        return <label key={p.id} className={`flex items-center gap-3 px-4 py-3 ${disabled ? "opacity-55" : "cursor-pointer hover:bg-brand-soft"}`}><input type="checkbox" disabled={disabled} checked={chosen.includes(p.id)} onChange={e => setChosen(ids => e.target.checked ? [...ids.filter(id => plans.find(item => item.id === id)?.subjectId !== p.subjectId), p.id] : ids.filter(id => id !== p.id))} className="accent-brand h-4 w-4" /><span className="flex-1 text-sm">{subjectLabel({ id: p.subjectId, name: p.subject.name, code: p.subject.code }, shared)}<span className="block text-xs text-muted">{enrolled ? "Already assigned" : !rate ? "Set a price for this month first" : twoFees.has(p.id) ? `${p.level} · this subject has more than one fee for ${p.level}; archive the extra in Subject fees › Price history` : p.level}</span></span><span className="text-sm tabular-nums font-medium">{rate ? `${formatRM(rate.amount)} / month` : "No price"}</span></label>;
      })}{!visible.length && <p className="p-4 text-sm text-muted">No priced subjects at this level.</p>}</div> : <p className="text-sm text-muted">Choose a level to see its subjects and monthly prices.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted">Prices come from Settings › Subject fees.</span><div className="flex items-center gap-3"><span className="text-sm">{chosen.length} subjects · {formatRM(total)} / month</span><button type="button" onClick={save} disabled={!chosen.length || pending} className="rounded-lg bg-brand text-white px-4 py-2 text-sm font-medium disabled:opacity-40">{pending ? "Assigning…" : "Assign selected subjects"}</button></div></div>
    </div>}
  </div>;
}
