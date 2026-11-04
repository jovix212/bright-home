"use client";

import { useRef, useState } from "react";
import { ActionForm } from "./ActionForm";
import { ContextActionForm } from "./ContextActionForm";
import { DatePicker } from "@/components/form/DatePicker";
import { receiveStudentPayment, allocateStudentCredit, receiveStudentPaymentInPlace, allocateStudentCreditInPlace, type StudentPaymentResult } from "@/app/actions/student-accounts";
import { roundMoney, suggestOldest } from "@/lib/teacher-calculation";
import { formatBillingMonth, formatRM } from "@/lib/format";

type Row = { id: string; number: number; month: string | null; issueDate: string; due: number };
type Props = {
  studentId: string; invoices: Row[]; teachers: { id: string; name: string }[];
  credits: { id: string; label: string; credit: number }[]; requestKey: string; date: string;
  highlightInvoiceId?: string; initialMode?: "new" | "credit";
  onSuccess?: (result: StudentPaymentResult) => void;
  onPendingChange?: (pending: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void; pending?: boolean;
};

export function StudentPaymentForm({ studentId, invoices, teachers, credits, requestKey, date,
  highlightInvoiceId, initialMode = "new", onSuccess, onPendingChange, onDirtyChange, pending = false }: Props) {
  const [mode, setMode] = useState<"new" | "credit">(initialMode === "credit" && credits.length ? "credit" : "new");
  const [amount, setAmount] = useState("");
  const [paymentId, setPaymentId] = useState(credits[0]?.id ?? "");
  const [holder, setHolder] = useState("CENTRE");
  const [dirty, setDirty] = useState(false);
  const [requestedMode, setRequestedMode] = useState<"new" | "credit" | null>(null);
  const newModeTrigger = useRef<HTMLButtonElement>(null);
  const creditModeTrigger = useRef<HTMLButtonElement>(null);
  const [allocations, setAllocations] = useState<Record<string, string>>(() => initialMode === "credit" && credits.length
    ? Object.fromEntries(suggestOldest(credits[0].credit, invoices).map(allocation => [allocation.invoiceId, String(allocation.amount)])) : {});
  const budget = mode === "new" ? Number(amount) || 0 : credits.find(c => c.id === paymentId)?.credit ?? 0;
  const outstanding = roundMoney(invoices.reduce((sum, invoice) => sum + invoice.due, 0));
  function changeDirty(value: boolean) { setDirty(value); onDirtyChange?.(value); }
  function replaceMode(next: "new" | "credit") {
    setMode(next);
    setAmount("");
    setHolder("CENTRE");
    setPaymentId(credits[0]?.id ?? "");
    setAllocations(next === "credit" && credits.length
      ? Object.fromEntries(suggestOldest(credits[0].credit, invoices).map(a => [a.invoiceId, String(a.amount)])) : {});
    setRequestedMode(null);
    changeDirty(false);
    (next === "new" ? newModeTrigger : creditModeTrigger).current?.focus();
  }
  function requestMode(next: "new" | "credit") {
    if (pending || next === mode) return;
    if (dirty) setRequestedMode(next);
    else replaceMode(next);
  }
  function suggest(value: number) {
    if (Number.isFinite(value) && value >= 0 && value <= 100_000_000) {
      setAllocations(Object.fromEntries(suggestOldest(roundMoney(value), invoices).map(a => [a.invoiceId, String(a.amount)])));
      changeDirty(true);
    }
  }
  const draft = invoices.map(invoice => ({ invoiceId: invoice.id, due: invoice.due, amount: Number(allocations[invoice.id] ?? 0) }));
  const entries = draft.filter(a => a.amount > 0).map(({ invoiceId, amount }) => ({ invoiceId, amount }));
  const total = roundMoney(entries.reduce((sum, allocation) => sum + allocation.amount, 0));
  const unused = roundMoney(budget - total);
  const invalidAmount = !Number.isFinite(budget) || budget < 0 || budget > 100_000_000 || Math.abs(budget * 100 - Math.round(budget * 100)) > 0.00001;
  const invalidAllocation = draft.some(a => !Number.isFinite(a.amount) || a.amount < 0 || a.amount > a.due || Math.abs(a.amount * 100 - Math.round(a.amount * 100)) > 0.00001);
  const error = invalidAmount ? "Enter a valid amount with at most two decimal places."
    : invalidAllocation ? "Check the allocations. Use up to each invoice’s outstanding balance, with at most two decimal places."
      : unused < 0 ? "Reduce allocations to match the available payment." : "";

  const review = <div className="ops-payment-review" aria-label="Payment review before saving" aria-live="polite">
    <div><span className="text-muted">{mode === "new" ? "Amount received" : "Available credit"}</span><strong className="tabular-nums">{invalidAmount ? "—" : formatRM(budget)}</strong></div>
    <div><span className="text-muted">Applied to invoices</span><strong className="tabular-nums">{invalidAllocation ? "—" : formatRM(total)}</strong></div>
    <div><span className="text-muted">{mode === "new" ? "Unused payment credit" : "Credit remaining"}</span><strong className={unused < 0 ? "text-danger tabular-nums" : "tabular-nums"}>{invalidAmount || invalidAllocation ? "—" : formatRM(unused)}</strong></div>
    <div className="ops-payment-after"><span>Outstanding after</span><strong className="tabular-nums">{error ? "Review amounts" : formatRM(roundMoney(outstanding - total))}</strong></div>
  </div>;
  const fields = <>
    <input type="hidden" name="studentId" value={studentId} />
    <input type="hidden" name="requestKey" value={requestKey} />
    <input type="hidden" name="allocations" value={JSON.stringify(entries)} />
    <p className="flex flex-wrap justify-between gap-2 text-sm"><span className="text-muted">Outstanding before</span><strong className="tabular-nums">{formatRM(outstanding)}</strong></p>
    {mode === "new" ? <>
      <label className="ops-label">Amount received (RM)<input className="ops-field" name="amount" type="number" step="0.01" min="0.01" max="100000000" required value={amount} onChange={e => { setAmount(e.target.value); suggest(Number(e.target.value)); }} /></label>
      <div className="ops-form-grid">
        <label className="ops-label">Date received<DatePicker label="Payment received date" name="receivedAt" defaultValue={date} required /></label>
        <label className="ops-label">Payment method<select name="method" className="ops-field" required><option>Bank transfer</option><option>Online banking</option><option>DuitNow</option><option>Cash</option><option>TNG</option><option>Other</option></select></label>
        <label className="ops-label">Where are the funds now?<select name="holder" className="ops-field" value={holder} onChange={e => setHolder(e.target.value)}><option value="CENTRE">Received by centre</option><option value="TEACHER">Still held by teacher</option></select></label>
        <label className="ops-label">Collecting teacher{holder === "CENTRE" && " (optional)"}<select name="teacherId" className="ops-field" defaultValue="" required={holder === "TEACHER"}><option value="">{holder === "TEACHER" ? "Choose the teacher holding the money" : "No teacher / paid directly"}</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      </div>
    </> : <label className="ops-label">Available payment credit<select name="paymentId" className="ops-field" value={paymentId} onChange={e => { setPaymentId(e.target.value); suggest(credits.find(c => c.id === e.target.value)?.credit ?? 0); }}>{credits.map(c => <option key={c.id} value={c.id}>{c.label} · {formatRM(c.credit)} unused</option>)}</select></label>}
    <section aria-label="Invoice allocations">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium text-sm">Apply to issued invoices</h3><button type="button" className="ops-link text-xs" onClick={() => suggest(budget)}>Suggest oldest month first</button></div>
      <div className="mt-2 divide-y divide-border">{invoices.map(invoice => <div key={invoice.id} className={`ops-allocation-row ${highlightInvoiceId === invoice.id ? "bg-brand-soft rounded-lg px-3" : ""}`}>
        <div className="min-w-0"><p className="text-sm font-medium">Invoice #{invoice.number}</p><p className="ops-note">{formatBillingMonth(invoice.month, invoice.issueDate)}</p><p className="ops-note">{formatRM(invoice.due)} outstanding</p>{highlightInvoiceId === invoice.id && <p className="ops-note text-brand-dark">Selected invoice</p>}</div>
        <label className="ops-label">Apply (RM)<input aria-label={`Allocate to invoice ${invoice.number}`} className="ops-field" type="number" min="0" max={invoice.due} step="0.01" value={allocations[invoice.id] ?? ""} onChange={e => setAllocations(previous => ({ ...previous, [invoice.id]: e.target.value }))} /></label>
      </div>)}{!invoices.length && <p className="ops-empty ops-note">No unpaid issued invoices. A new payment will remain available as credit.</p>}</div>
    </section>
    {mode === "new" && <details><summary className="ops-note cursor-pointer">Add a reference or note (optional)</summary><label className="ops-label mt-3">Reference / note<input name="reference" className="ops-field" maxLength={250} placeholder="Optional bank or cash reference" /></label></details>}
    {error && <p role="alert" className="ops-error">{error}</p>}
    <p className="ops-note">Oldest unpaid months are suggested first. Review the amounts and verify teacher-held funds before saving. Handovers are recorded separately.</p>
    {onSuccess && <p className="ops-note">If the result is unclear, keep this draft open and check the account before starting another payment. A retry keeps the same submission reference.</p>}
    {!onSuccess && review}
  </>;
  const submitDisabled = Boolean(error) || budget <= 0 || mode === "credit" && total <= 0;
  const submit = mode === "new" ? "Save verified payment" : "Apply credit to invoices";
  return <div className={onSuccess ? "flex h-full min-h-0 flex-col" : "space-y-4"} onChangeCapture={() => changeDirty(true)}>
    <div className={`flex shrink-0 flex-wrap gap-2 ${onSuccess ? "px-5 pt-4" : ""}`}>
      <button ref={newModeTrigger} type="button" disabled={pending} className="ops-tab" aria-current={mode === "new" ? "page" : undefined} onClick={() => requestMode("new")}>Record payment</button>
      <button ref={creditModeTrigger} type="button" disabled={pending || !credits.length} className="ops-tab disabled:opacity-40" aria-current={mode === "credit" ? "page" : undefined} onClick={() => requestMode("credit")}>Apply existing credit</button>
    </div>
    {requestedMode && <div role="alert" className="shrink-0 border-b border-border p-5 space-y-3"><p className="text-sm">Switch and clear what you’ve entered? The amount, how it’s split across invoices and the payment details will be cleared.</p><div className="flex flex-wrap gap-2"><button type="button" className="ops-button-secondary" disabled={pending} onClick={() => { setRequestedMode(null); (mode === "new" ? newModeTrigger : creditModeTrigger).current?.focus(); }}>Keep editing</button><button type="button" className="ops-button-secondary" disabled={pending} onClick={() => replaceMode(requestedMode)}>Discard draft and switch</button></div></div>}
    {onSuccess ? <ContextActionForm key={mode} editorLayout review={review} submitDisabled={submitDisabled || requestedMode !== null} action={mode === "new" ? receiveStudentPaymentInPlace : allocateStudentCreditInPlace} submit={submit} onSuccess={onSuccess} onPendingChange={onPendingChange} onDirtyChange={changeDirty}>{() => fields}</ContextActionForm>
      : <ActionForm key={mode} submitDisabled={submitDisabled || requestedMode !== null} action={mode === "new" ? receiveStudentPayment : allocateStudentCredit} submit={submit}>{fields}</ActionForm>}
  </div>;
}
