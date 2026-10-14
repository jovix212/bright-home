"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { previewMonthlyInvoices, issueMonthlyInvoices, type MonthlyResult } from "@/app/actions/monthly-invoices";
import type { MonthlyPreview, MiscLine } from "@/lib/tuition-billing";
import { formatRM } from "@/lib/format";

const input = "w-full px-3 py-2 rounded-lg border border-border bg-[var(--surface)] text-sm";
type State = { previews: MonthlyPreview[]; results: MonthlyResult[]; error: string; selection: string; month: string };
const initial: State = { previews: [], results: [], error: "", selection: "", month: "" };
export function MonthlyInvoiceForm({ students, initialStudent, today, canMisc }: {
  students: { id: string; name: string }[]; initialStudent: string; today: string; canMisc: boolean;
}) {
  const [selected, setSelected] = useState<string[]>(students.some(s => s.id === initialStudent) ? [initialStudent] : []);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [extras, setExtras] = useState<Record<string, MiscLine[]>>({});
  const [progress, setProgress] = useState("");
  const [state, formAction, pending] = useActionState(async (previous: State, form: FormData): Promise<State> => {
    const selection = [...selected].sort().join(",");
    const issuedResults: MonthlyResult[] = [];
    try {
      if (!selected.length) return { ...previous, error: "Select at least one student." };
      if (form.get("operation") !== "issue") {
        const previews: MonthlyPreview[] = [];
        for (let offset = 0; offset < selected.length; offset += 25) {
          setProgress(`Loading ${Math.min(offset + 25, selected.length)} of ${selected.length}…`);
          previews.push(...await previewMonthlyInvoices(selected.slice(offset, offset + 25), month));
        }
        return { previews, results: [], error: "", selection, month };
      }
      if (previous.selection !== selection || previous.month !== month || previous.previews.some(p => p.error) || previous.previews.length !== selected.length) {
        return { ...previous, error: "Preview the current selection and correct/remove students with errors before issuing." };
      }
      for (let offset = 0; offset < previous.previews.length; offset += 25) {
        setProgress(`Issuing ${Math.min(offset + 25, selected.length)} of ${selected.length}…`);
        issuedResults.push(...await issueMonthlyInvoices({ month, issueDate: String(form.get("issueDate") ?? ""), dueDate: String(form.get("dueDate") ?? ""), notes: String(form.get("notes") ?? ""),
          students: previous.previews.slice(offset, offset + 25).map(p => ({ studentId: p.studentId, fingerprint: p.fingerprint, extras: extras[p.studentId] ?? [] })) }));
      }
      return { ...previous, results: issuedResults, error: "" };
    } catch (error) { return { ...previous, results: issuedResults.length ? issuedResults : previous.results, error: error instanceof Error ? error.message : "Unable to complete this group. Preview and retry; existing monthly invoices are protected against duplication." }; }
    finally { setProgress(""); }
  }, initial);
  const current = state.selection === [...selected].sort().join(",") && state.month === month;
  const ready = current && state.previews.length === selected.length && selected.length > 0 && !state.previews.some(p => p.error);
  function updateExtra(id: string, index: number, patch: Partial<MiscLine>) {
    setExtras(all => ({ ...all, [id]: (all[id] ?? []).map((item, i) => i === index ? { ...item, ...patch } : item) }));
  }
  return <form action={formAction} className="space-y-5">
    {state.error && <p role="alert" className="text-[var(--danger)]">{state.error}</p>}
    <section className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-4">
      <label className="block text-sm">Billing month<input type="month" value={month} onChange={e => setMonth(e.target.value)} required className={input} disabled={pending} /></label>
      <div className="flex gap-4"><button type="button" disabled={pending} onClick={() => setSelected(students.map(s => s.id))} className="underline text-sm">Select all</button><button type="button" disabled={pending} onClick={() => setSelected([])} className="underline text-sm">Clear</button></div>
      <div className="grid sm:grid-cols-3 gap-3">{students.map(s => <label key={s.id} className="flex gap-2 text-sm"><input type="checkbox" checked={selected.includes(s.id)} disabled={pending} onChange={e => setSelected(ids => e.target.checked ? [...ids, s.id] : ids.filter(id => id !== s.id))} />{s.name}</label>)}</div>
      {!students.length && <p>No active students available. Ask admin to assign students and subject fees.</p>}
      <button name="operation" value="preview" disabled={pending || !selected.length} className="px-4 py-2 rounded-lg border border-border disabled:opacity-50">Load subject fees / Preview</button>
    </section>
    {current && state.previews.map(p => <section key={p.studentId} className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-3">
      <h2 className="font-medium">{p.studentName || students.find(s => s.id === p.studentId)?.name}</h2>
      {p.error ? <p role="alert">{p.error}</p> : p.existingId ? <Link href={`/invoices/${p.existingId}`} className="underline">Monthly invoice already exists — view it</Link> : <>
        {p.lines.map(line => <div key={line.enrollmentId} className="flex justify-between gap-3 text-sm"><span>{line.description}</span><span>{formatRM(line.amount)}</span></div>)}
        {(extras[p.studentId] ?? []).map((item, i) => <div key={i} className="grid sm:grid-cols-[1fr_110px_80px_auto] gap-2">
          <input aria-label="Extra description" placeholder="Miscellaneous description" value={item.description} onChange={e => updateExtra(p.studentId, i, { description: e.target.value })} required disabled={pending} className={input} />
          <input aria-label="Extra price" type="number" min="0" step="0.01" value={item.unitPrice} onChange={e => updateExtra(p.studentId, i, { unitPrice: Number(e.target.value) })} disabled={pending} className={input} />
          <input aria-label="Extra quantity" type="number" min="0.01" step="0.01" value={item.quantity} onChange={e => updateExtra(p.studentId, i, { quantity: Number(e.target.value) })} disabled={pending} className={input} />
          <button type="button" disabled={pending} onClick={() => setExtras(all => ({ ...all, [p.studentId]: all[p.studentId].filter((_, j) => j !== i) }))}>Remove</button>
        </div>)}
        {canMisc && <button type="button" disabled={pending} onClick={() => setExtras(all => ({ ...all, [p.studentId]: [...(all[p.studentId] ?? []), { description: "", unitPrice: 0, quantity: 1 }] }))} className="underline text-sm">+ Add miscellaneous charge for this student</button>}
        <p className="font-medium">Total: {formatRM(p.total + (extras[p.studentId] ?? []).reduce((sum, e) => sum + Math.round(e.unitPrice * e.quantity * 100) / 100, 0))}</p>
      </>}
    </section>)}
    <section className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-3">
      <div className="grid sm:grid-cols-2 gap-3"><label>Issue date<input type="date" name="issueDate" required defaultValue={today} disabled={pending} className={input} /></label><label>Due date (optional)<input type="date" name="dueDate" disabled={pending} className={input} /></label></div>
      <label className="block">Notes<input name="notes" maxLength={2000} disabled={pending} className={input} /></label>
      <p className="text-sm text-[var(--muted)]">Creates unpaid invoices. Earlier unpaid invoices remain separate. Issuing does not send a message or create a receipt.</p>
      <button name="operation" value="issue" disabled={pending || !ready} className="px-4 py-2 rounded-lg bg-[var(--brand)] text-white disabled:opacity-50">{pending ? "Working…" : selected.length > 1 ? `Issue ${selected.length} monthly invoices` : "Issue invoice"}</button>
      {progress && <p aria-live="polite">{progress}</p>}
    </section>
    {!!state.results.length && <section aria-live="polite" className="space-y-2"><p>{state.results.filter(r => r.invoiceId && !r.existing).length} created · {state.results.filter(r => r.existing).length} already existed · {state.results.filter(r => r.error).length} failed</p>{state.results.map(r => <p key={r.studentId}>{students.find(s => s.id === r.studentId)?.name}: {r.invoiceId ? <Link href={`/invoices/${r.invoiceId}`} className="underline">{r.existing ? "View existing invoice" : "View issued invoice"}</Link> : r.error}</p>)}</section>}
  </form>;
}
