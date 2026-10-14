"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSubject, saveFeeMatrix, setCatalogueActive } from "@/app/actions/fee-plans";
import { BillingActionForm } from "@/components/BillingActionForm";
import { effectiveRate } from "@/lib/tuition-calculation";
import { formatRM } from "@/lib/format";

type Subject = { id: string; name: string; code: string; active: boolean; feePlans: { id: string; label: string; level: string; mode: string; active: boolean; rates: { id: string; effectiveMonth: string; amount: number }[] }[] };
const field = "rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30";
export function FeeMatrix({ subjects, initialMonth }: { subjects: Subject[]; initialMonth: string }) {
  const router = useRouter();
  const [month, setMonth] = useState(initialMonth);
  const [group, setGroup] = useState("secondary");
  const [mode, setMode] = useState("");
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [extraLevels, setExtraLevels] = useState<string[]>([]);
  const [newLevel, setNewLevel] = useState("");
  const [adding, setAdding] = useState(false);
  const [history, setHistory] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const defaults = group === "primary" ? Array.from({ length: 6 }, (_, i) => `Standard ${i + 1}`) : Array.from({ length: 5 }, (_, i) => `Form ${i + 1}`);
  const known = subjects.flatMap(s => s.feePlans.filter(p => p.mode === mode && p.active).map(p => p.level));
  const levels = [...new Set([...defaults, ...known.filter(l => group === "primary" ? /^(Standard|Year|Std)/i.test(l) : !/^(Standard|Year|Std)/i.test(l)), ...extraLevels])];
  const modes = [...new Set(["", ...subjects.flatMap(s => s.feePlans.map(p => p.mode))])];
  const active = subjects.filter(s => s.active);
  const changes = Object.entries(draft).filter(([, value]) => value.trim() !== "");
  function reset() { setDraft({}); setError(""); setMessage(""); }
  function save() {
    startTransition(async () => {
      setError(""); setMessage("");
      const cells = changes.map(([key, value]) => { const [subjectId, level] = JSON.parse(key) as [string, string]; return { subjectId, level, amount: Number(value) }; });
      if (!cells.length) { setError("Enter at least one new price to save."); return; }
      const result = await saveFeeMatrix({ month, mode, cells });
      if (result.error) setError(result.error);
      else { setMode(mode.trim()); setDraft({}); setMessage(`${cells.length} prices saved, effective ${month}.`); router.refresh(); }
    });
  }
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="inline-flex rounded-lg border border-border bg-surface p-1">{[["secondary", "Secondary school"], ["primary", "Primary school"]].map(([value, label]) => <button key={value} disabled={pending} type="button" onClick={() => { setGroup(value); setError(""); setMessage(""); }} className={`px-4 py-2 rounded-md text-sm font-medium ${group === value ? "bg-brand-soft text-brand-dark" : "text-muted hover:text-foreground"}`}>{label}</button>)}</div>
      <div className="flex gap-2"><button type="button" onClick={() => setHistory(!history)} className={`${field} hover:bg-surface-soft`}>{history ? "Hide price history" : "Price history"}</button><button type="button" onClick={() => setAdding(!adding)} className={`${field} font-medium`}>{adding ? "Close" : "+ Add subject"}</button></div>
    </div>
    {adding && <div className="rounded-xl border border-border bg-surface p-5"><BillingActionForm action={createSubject} label="Add subject"><div className="grid sm:grid-cols-2 gap-4 max-w-xl"><label className="text-sm">Subject name<input className={`${field} block w-full mt-1`} name="name" required placeholder="Bahasa Melayu" /></label><label className="text-sm">Short code<input className={`${field} block w-full mt-1`} name="code" required placeholder="BM" /></label></div></BillingActionForm></div>}
    <section className="rounded-xl border border-border bg-surface overflow-hidden">
      <div className="flex flex-wrap items-end gap-4 px-5 py-4 border-b border-border bg-surface-soft">
        <label className="text-xs font-medium text-muted">Prices effective from<input type="month" value={month} onChange={e => { setMonth(e.target.value); reset(); }} onBlur={e => { if (e.target.value !== month) { setMonth(e.target.value); reset(); } }} disabled={pending || changes.length > 0} className={`${field} block mt-1 text-foreground`} /></label>
        <label className="text-xs font-medium text-muted">Class mode (optional)<input list="fee-class-modes" value={mode} placeholder="Standard fees" onChange={e => { setMode(e.target.value); reset(); }} disabled={pending || changes.length > 0} className={`${field} block mt-1 text-foreground w-44`} /><datalist id="fee-class-modes">{modes.filter(Boolean).map(m => <option key={m} value={m} />)}</datalist></label>
        <div className="flex-1 min-w-48 text-sm text-muted pb-2">Enter RM per month. A blank cell means no price is set; enter 0 for a free subject.</div>
      </div>
      {error && <p role="alert" className="px-5 py-3 text-sm bg-danger/10 text-danger">{error}</p>}
      {message && <p role="status" className="px-5 py-3 text-sm bg-success/10 text-success">{message}</p>}
      <div className="overflow-x-auto"><table className="w-full text-sm border-collapse">
        <thead><tr className="bg-surface-soft border-b border-border"><th className="text-left px-5 py-3 min-w-52 sticky left-0 bg-surface-soft z-10">Subject</th>{levels.map(l => <th key={l} className="text-left px-3 py-3 min-w-36 font-medium">{l}<span className="block text-xs text-muted font-normal">RM / month</span></th>)}</tr></thead>
        <tbody>{active.map(s => <tr key={s.id} className="border-b border-border last:border-0 hover:bg-surface-soft/50">
          <th className="px-5 py-4 text-left sticky left-0 bg-surface z-10"><div className="font-medium">{s.name}</div><div className="text-xs text-muted mt-1 font-normal">{s.code}</div></th>
          {levels.map(level => {
            const plans = s.feePlans.filter(p => p.active && p.level === level && p.mode === mode);
            const rate = effectiveRate(plans[0]?.rates ?? [], month);
            const key = JSON.stringify([s.id, level]);
            const conflict = plans.length > 1;
            const locked = rate?.effectiveMonth === month;
            return <td key={level} className="px-3 py-3 align-top"><input type="number" step="0.01" min="0" max="1000000" aria-label={`${s.name}, ${level}`} disabled={pending || conflict || locked} value={draft[key] ?? (rate ? String(rate.amount) : "")} placeholder="—" onChange={e => setDraft(all => ({ ...all, [key]: e.target.value }))} className={`w-full min-w-24 rounded-md border px-3 py-2 tabular-nums focus:outline-none focus:ring-2 focus:ring-brand/30 ${draft[key] !== undefined ? "border-brand bg-brand-soft" : "border-border bg-surface"} disabled:opacity-70`} /><span className="block text-[11px] text-muted mt-1 h-4">{conflict ? "Multiple tags: review history" : locked ? "Saved for this month" : rate ? `From ${rate.effectiveMonth}` : "Not set"}</span></td>;
          })}
        </tr>)}</tbody>
      </table></div>
      {!active.length && <div className="p-10 text-center text-muted"><p>No subjects yet.</p><button onClick={() => setAdding(true)} type="button" className="text-brand-dark underline mt-2">Add your first subject</button></div>}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-t border-border">
        <div className="flex gap-2"><input aria-label="Additional school level" value={newLevel} onChange={e => setNewLevel(e.target.value)} className={`${field} w-40`} placeholder="Another level" /><button type="button" disabled={!newLevel.trim() || pending} onClick={() => { setExtraLevels(all => [...all, newLevel.trim()]); setNewLevel(""); }} className="text-sm text-brand-dark font-medium">+ Add column</button></div>
        <div className="flex items-center gap-3"><span className="text-xs text-muted">{changes.length ? `${changes.length} changed cells` : "No unsaved changes"}</span>{Object.keys(draft).length > 0 && <button type="button" disabled={pending} onClick={reset} className="text-xs text-muted underline">Discard changes</button>}<button type="button" disabled={pending || !changes.length} onClick={save} className="rounded-lg px-5 py-2.5 bg-brand text-white text-sm font-medium disabled:opacity-40">{pending ? "Saving…" : "Save prices"}</button></div>
      </div>
    </section>
    <p className="text-xs text-muted">Saved prices stay in history. Choose a new effective month to change them. Issued invoices keep their original amounts. <Link href="/students" className="text-brand-dark underline">Go to students to assign subjects →</Link></p>
    {history && <section className="border border-border rounded-xl bg-surface overflow-hidden">
      <div className="px-5 py-4 border-b border-border font-medium">Price history & archived subjects</div>
      <div className="overflow-auto max-h-96"><table className="w-full text-sm"><thead className="bg-surface-soft"><tr>{["Subject / level", "Mode", "Saved prices", "Price tag"].map(h => <th key={h} className="px-5 py-3 text-left">{h}</th>)}</tr></thead><tbody>{subjects.flatMap(s => s.feePlans.map(p => <tr key={p.id} className="border-t border-border"><td className="px-5 py-3">{s.name} · {p.level}</td><td className="px-5 py-3 text-muted">{p.mode || "Standard"}</td><td className="px-5 py-3 tabular-nums">{p.rates.map(r => <div key={r.id} className="text-xs py-1">{r.effectiveMonth} · {formatRM(r.amount)}</div>)}{!p.rates.length && <span className="text-muted text-xs">No prices yet</span>}</td><td className="px-5 py-3"><BillingActionForm action={setCatalogueActive} label={p.active ? "Archive tag" : "Reactivate tag"}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kind" value="plan" /><input type="hidden" name="active" value={String(!p.active)} /></BillingActionForm></td></tr>))}</tbody></table></div>
      <div className="p-5 flex flex-wrap gap-5">{subjects.map(s => <BillingActionForm key={s.id} action={setCatalogueActive} label={s.active ? `Archive ${s.name}` : `Reactivate ${s.name}`}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="kind" value="subject" /><input type="hidden" name="active" value={String(!s.active)} /></BillingActionForm>)}</div>
    </section>}

  </div>;
}
