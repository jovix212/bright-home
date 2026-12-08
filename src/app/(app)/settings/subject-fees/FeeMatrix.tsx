"use client";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSubject, updateSubject, saveFeeMatrix, setCatalogueActive, deleteSubject } from "@/app/actions/fee-plans";
import { ConfirmSubmit } from "@/components/ConfirmDialog";
import { BillingActionForm } from "@/components/BillingActionForm";
import { effectiveRate } from "@/lib/tuition-calculation";
import { formatRM } from "@/lib/format";

type Subject = { id: string; name: string; code: string; active: boolean; used?: boolean; feePlans: { id: string; label: string; level: string; mode: string; active: boolean; rates: { id: string; effectiveMonth: string; amount: number }[] }[] };
const field = "rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30";
export function FeeMatrix({ subjects, initialMonth }: { subjects: Subject[]; initialMonth: string }) {
  const router = useRouter();
  const [month, setMonth] = useState(initialMonth);
  const [group, setGroup] = useState("secondary");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [history, setHistory] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const defaults = group === "primary" ? Array.from({ length: 6 }, (_, i) => `Standard ${i + 1}`) : Array.from({ length: 5 }, (_, i) => `Form ${i + 1}`);
  const levels = defaults;
  const active = subjects.filter(s => s.active);
  const changes = Object.entries(draft).filter(([, value]) => value.trim() !== "");
  function reset() { setDraft({}); setError(""); setMessage(""); }
  function save() {
    startTransition(async () => {
      setError(""); setMessage("");
      const cells = changes.map(([key, value]) => { const [subjectId, level] = JSON.parse(key) as [string, string]; return { subjectId, level, amount: Number(value) }; });
      if (!cells.length) { setError("Enter at least one new price to save."); return; }
      const result = await saveFeeMatrix({ month, cells, reason });
      if (result.error) setError(result.error);
      else { setDraft({}); setReason(""); setMessage(`${cells.length} prices saved, effective ${month}.`); router.refresh(); }
    });
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="inline-flex w-full sm:w-auto rounded-lg border border-border bg-surface p-1">{[["secondary", "Secondary school"], ["primary", "Primary school"]].map(([value, label]) => <button key={value} disabled={pending} type="button" onClick={() => { setGroup(value); setError(""); setMessage(""); }} className={`min-w-0 flex-1 sm:flex-none px-3 py-2 rounded-md text-sm font-medium ${group === value ? "bg-brand-soft text-brand-dark" : "text-muted hover:text-foreground"}`}>{label}</button>)}</div>
      <div className="flex gap-2"><button type="button" onClick={() => setHistory(!history)} className={`${field} hover:bg-surface-soft`}>{history ? "Hide price history" : "Price history"}</button><button type="button" onClick={() => { setAdding(!adding); setEditing(null); }} className={`${field} font-medium`}>{adding ? "Close" : "+ Add subject"}</button></div>
    </div>
    {adding && <div className="rounded-xl border border-border bg-surface p-5"><BillingActionForm action={createSubject} label="Add subject"><div className="grid sm:grid-cols-2 gap-4 max-w-xl"><label className="text-sm">Subject name<input className={`${field} block w-full mt-1`} name="name" required placeholder="Bahasa Melayu" /></label><label className="text-sm">Short code<input className={`${field} block w-full mt-1`} name="code" required placeholder="BM" /></label></div></BillingActionForm></div>}
    {editing && subjects.find(s => s.id === editing) && <SubjectEditor key={editing} subject={subjects.find(s => s.id === editing)!} onClose={() => setEditing(null)} />}
    <section className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="flex flex-wrap items-end gap-4 px-5 py-4 border-b border-border bg-surface-soft">
        <label className="block min-w-0 w-full sm:w-auto text-xs font-medium text-muted">New prices start from<MonthYearPicker label="New prices start from" value={month} required onChange={value => { setMonth(value); reset(); }} disabled={pending || changes.length > 0} className="mt-1 w-full sm:w-56 text-foreground" /></label>

        <div className="flex-1 min-w-48 text-sm text-muted pb-2">Enter RM per month once. A price stays in force every month until you change it, so there is nothing to re-enter each month. A blank cell means no price; enter 0 for a free subject.</div>
      </div>
      {error && <p role="alert" className="px-5 py-3 text-sm bg-danger/10 text-danger">{error}</p>}
      {message && <p role="status" className="px-5 py-3 text-sm bg-success/10 text-success">{message}</p>}
      <div className="overflow-x-auto"><table className="w-full text-sm border-collapse">
        <thead><tr className="bg-surface-soft border-b border-border"><th className="text-left px-5 py-3 min-w-36 sm:min-w-52 sm:sticky sm:left-0 bg-surface-soft z-10">Subject</th>{levels.map(l => <th key={l} className="text-left px-3 py-3 min-w-36 font-medium">{l}<span className="block text-xs text-muted font-normal">RM / month</span></th>)}<th className="px-3 py-3"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{active.map(s => <tr key={s.id} className="border-b border-border last:border-0 hover:bg-surface-soft/50">
          <th className="px-5 py-4 text-left sm:sticky sm:left-0 bg-surface z-10"><div className="font-medium">{s.name}</div><div className="text-xs text-muted mt-1 font-normal">{s.code}</div></th>
          {levels.map(level => {
            const plans = s.feePlans.filter(p => p.active && p.level === level && p.mode === "");
            const rate = effectiveRate(plans[0]?.rates ?? [], month);
            const key = JSON.stringify([s.id, level]);
            const conflict = plans.length > 1;
            const locked = rate?.effectiveMonth === month;
            return <td key={level} className="px-3 py-3 align-top"><input type="number" step="0.01" min="0" max="1000000" aria-label={`${s.name}, ${level}`} disabled={pending || conflict || locked} value={draft[key] ?? (rate ? String(rate.amount) : "")} placeholder="—" onChange={e => setDraft(all => ({ ...all, [key]: e.target.value }))} className={`w-full min-w-24 rounded-md border px-3 py-2 tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30 ${draft[key] !== undefined ? "border-brand bg-brand-soft" : "border-border bg-surface"} disabled:opacity-70`} /><span className="block text-[11px] text-muted mt-1 h-4">{conflict ? "Two fees set: hide one in Price history" : locked ? "Saved for this month" : rate ? `From ${rate.effectiveMonth}` : "Not set"}</span></td>;
          })}
          {/* Edit and delete sit at the right of each subject, and delete always asks first. */}
          <td className="px-3 py-3 align-top whitespace-nowrap"><div className="flex items-center gap-2"><button type="button" disabled={pending} onClick={() => { setEditing(s.id); setAdding(false); }} className="ops-button-secondary">Edit</button>
            <form action={deleteSubject}><input type="hidden" name="id" value={s.id} /><ConfirmSubmit message={s.used ? `Remove ${s.name}? Students have been enrolled in it, so it will be hidden from all lists instead of deleted. Past invoices and history stay. You can show it again from Price history.` : `Delete ${s.name} and its prices? No student has been enrolled in it.`} confirmLabel={s.used ? "Hide subject" : "Delete subject"} className="ops-button-secondary ops-button-danger">Delete</ConfirmSubmit></form></div></td>
        </tr>)}</tbody>
      </table></div>
      {!active.length && <div className="p-10 text-center text-muted"><p>No subjects yet.</p><button onClick={() => setAdding(true)} type="button" className="text-brand-dark underline mt-2">Add your first subject</button></div>}
      <div className="flex flex-wrap items-center justify-end gap-4 px-5 py-4 border-t border-border">

        <div className="flex flex-wrap items-center gap-3"><input value={reason} onChange={e => setReason(e.target.value)} maxLength={300} disabled={pending} aria-label="Reason for price change" placeholder="Reason for change (optional, shown in history)" className={`${field} w-72`} /><span className="text-xs text-muted">{changes.length ? `${changes.length} changed cells` : "No unsaved changes"}</span>{Object.keys(draft).length > 0 && <button type="button" disabled={pending} onClick={reset} className="text-xs text-muted underline">Discard changes</button>}<button type="button" disabled={pending || !changes.length} onClick={save} className="rounded-lg px-5 py-2.5 bg-brand text-white text-sm font-medium disabled:opacity-40">{pending ? "Saving…" : "Save prices"}</button></div>
      </div>
    </section>
    <p className="text-xs text-muted">Saved prices stay in history. Choose a new effective month to change them. Issued invoices keep their original amounts. <Link href="/students" className="text-brand-dark underline">Go to students to assign subjects →</Link></p>
    {history && <section className="border border-border rounded-xl bg-surface overflow-hidden">
      <div className="px-5 py-4 border-b border-border"><div className="font-medium">Price history</div><p className="text-xs text-muted mt-1">Every price each subject has had, by form. “Hide this fee” takes one subject-and-form price out of the assign list without losing its history.</p></div>
      <div className="overflow-auto max-h-96"><table className="w-full text-sm"><thead className="bg-surface-soft"><tr>{["Subject / form", "Prices over time", ""].map(h => <th key={h} className="px-5 py-3 text-left">{h}</th>)}</tr></thead><tbody>{subjects.flatMap(s => s.feePlans.map(p => <tr key={p.id} className="border-t border-border"><td className="px-5 py-3">{s.name} · {p.level}</td><td className="px-5 py-3 tabular-nums">{p.rates.map(r => <div key={r.id} className="text-xs py-1">{r.effectiveMonth} · {formatRM(r.amount)}</div>)}{!p.rates.length && <span className="text-muted text-xs">No prices yet</span>}</td><td className="px-5 py-3"><BillingActionForm action={setCatalogueActive} label={p.active ? "Hide this fee" : "Show this fee again"}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value="plan" /><input type="hidden" name="active" value={String(!p.active)} /></BillingActionForm></td></tr>))}</tbody></table></div>
      {subjects.some(s => !s.active) && <div className="px-5 pt-4 text-sm font-medium border-t border-border">Hidden subjects</div>}<div className="p-5 flex flex-wrap gap-5">{subjects.filter(s => !s.active).map(s => <BillingActionForm key={s.id} action={setCatalogueActive} label={`Show ${s.name} again`}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="kind" value="subject" /><input type="hidden" name="active" value={String(!s.active)} /></BillingActionForm>)}</div>
    </section>}

  </div>;
}

function SubjectEditor({ subject, onClose }: { subject: Subject; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(subject.name);
  const [code, setCode] = useState(subject.code);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function save() { startTransition(async () => {
    setError("");
    const result = await updateSubject({ id: subject.id, name, code });
    if (result.error) setError(result.error);
    else { router.refresh(); onClose(); }
  }); }
  return <section className="rounded-xl border border-brand/40 bg-surface p-5 space-y-4">
    <div className="flex items-center justify-between gap-3"><h2 className="text-sm font-semibold">Edit subject · {subject.name}</h2><button type="button" disabled={pending} onClick={onClose} className="text-xs text-muted hover:text-foreground">Cancel</button></div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <div className="flex flex-wrap items-end gap-4"><label className="text-xs font-medium text-muted flex-1 min-w-48">Subject name<input autoFocus aria-label="Edit subject name" value={name} onChange={e => setName(e.target.value)} disabled={pending} maxLength={120} className={`${field} block w-full mt-1 text-foreground`} /></label><label className="text-xs font-medium text-muted">Short code<input aria-label="Edit subject code" value={code} onChange={e => setCode(e.target.value)} disabled={pending} maxLength={80} className={`${field} block w-40 mt-1 text-foreground`} /></label><button type="button" disabled={pending || !name.trim() || !code.trim()} onClick={save} className="rounded-lg bg-brand text-white px-5 py-2 text-sm font-medium disabled:opacity-40">{pending ? "Saving…" : "Save subject"}</button></div>
  </section>;
}
