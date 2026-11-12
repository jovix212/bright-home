"use client";

import { submitKeepingInput } from "@/components/form/useSavedAction";
import Link from "next/link";
import { useActionState, useState } from "react";
import { takeFamilyPayment, type CounterPaymentResult } from "@/app/actions/counter";
import type { ContextMutationState } from "@/lib/context-forms";
import { DatePicker } from "@/components/form/DatePicker";
import { formatRM, formatDateShort } from "@/lib/format";
import { roundMoney, suggestOldest } from "@/lib/teacher-calculation";
import { receiptNo } from "@/lib/receipt-number";

// Every family starts on Cash, the most common method: a choice remembered from the
// last family could record a cash payment as TNG without anyone noticing.
const METHODS = ["Cash", "DuitNow", "Bank transfer", "TNG"] as const;
const MORE_METHODS = ["Online banking", "Other"] as const;
const monthWord = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "long", timeZone: "UTC" });

type Open = { id: string; studentId: string; studentName: string; month: string; issueDate: string; due: number };
type Props = {
  familyKey: string; owes: number; open: Open[]; teachers: { id: string; name: string }[];
  today: string; centreName: string; parentPhone: string; requestKey: string;
  /** Child names by id, kept so receipts still name each child once nothing is owed. */
  names: Record<string, string>;
};

export function CounterPayment({ familyKey, owes, open, teachers, today, centreName, parentPhone, requestKey, names }: Props) {
  const [state, action, pending] = useActionState<ContextMutationState<CounterPaymentResult>, FormData>(takeFamilyPayment, { status: "idle" });
  const [amount, setAmount] = useState(owes > 0 ? String(owes) : "");
  const children = Object.entries(names);
  const [creditChild, setCreditChild] = useState(children[0]?.[0] ?? "");
  const [method, setMethod] = useState<string>("Cash");
  const [otherDate, setOtherDate] = useState(false);
  const [teacherTook, setTeacherTook] = useState(false);
  const [holder, setHolder] = useState("CENTRE");
  const pick = (next: string) => setMethod(next);

  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
  // Preview the split exactly as the server will make it: oldest service month first.
  // Anything beyond what is owed is kept as credit on one child.
  const extra = valid ? roundMoney(Math.max(0, value - owes)) : 0;
  const plan = valid ? suggestOldest(roundMoney(value - extra), open.map(o => ({ id: o.id, due: o.due, month: o.month, issueDate: o.issueDate }))).filter(p => p.amount > 0) : [];
  const covered = [...new Set(plan.map(p => open.find(o => o.id === p.invoiceId)!.month))].sort().map(monthWord);
  const after = roundMoney(Math.max(0, owes - (valid ? value : 0)));

  if (state.status === "success") {
    const r = state.result;
    const lines = r.payments.map(p => `${names[p.studentId] ?? "Student"} ${formatRM(p.amount)}${p.credit > 0 ? ` (${formatRM(p.credit)} kept as credit)` : ""}`).join(", ");
    const text = `${centreName}: payment received ${formatRM(r.total)} (${r.method}) on ${formatDateShort(r.receivedAt)} for ${lines}. Receipt ${r.payments[0] ? receiptNo(r.payments[0]) : ""}. Thank you.`;
    const digits = parentPhone.replace(/\D/g, "");
    const wa = digits ? `https://wa.me/${digits.startsWith("60") ? digits : `6${digits}`}?text=${encodeURIComponent(text)}` : null;
    return <section className="ctr-pay" aria-labelledby="ctr-pay-title" aria-live="polite">
      <h2 id="ctr-pay-title">Payment taken</h2>
      <p className="ctr-paid-figure">{formatRM(r.total)}<small>{r.method} · {formatDateShort(r.receivedAt)}</small></p>
      <ul className="ctr-receipts">{r.payments.map(p => <li key={p.id}><span>{names[p.studentId]}{p.credit > 0 && <small className="block text-muted">{formatRM(p.credit)} kept as credit</small>}</span><strong className="tabular-nums">{formatRM(p.amount)}</strong></li>)}</ul>
      <div className="ctr-actions">
        {r.payments[0] && <Link className="ops-button-secondary" href={`/payments/${r.payments[0].id}`} target="_blank">Print receipt {receiptNo(r.payments[0])}</Link>}
        {wa && <a className="ops-button-primary" href={wa} target="_blank" rel="noreferrer">WhatsApp receipt to parent</a>}
        <Link className="ops-button-secondary" href="/counter">Next family</Link>
      </div>
    </section>;
  }

  // Stays mounted after a payment clears the family, so the receipt step above survives the refresh.
  if (owes <= 0 && !children.length) return null;
  return <form action={action} onSubmit={submitKeepingInput(action, pending)} className="ctr-pay" aria-labelledby="ctr-pay-title">
    <h2 id="ctr-pay-title">{owes > 0 ? "Take payment" : "Take payment in advance"}</h2>
    <input type="hidden" name="requestKey" value={requestKey} />
    <input type="hidden" name="familyKey" value={familyKey} />
    <input type="hidden" name="method" value={method} />
    <label className="ops-label" htmlFor="ctr-amount">Amount received</label>
    <div className="ctr-amount"><span>RM</span><input id="ctr-amount" name="amount" inputMode="decimal" type="number" step="0.01" min="0.01" required value={amount} onChange={e => setAmount(e.target.value)} /></div>
    <p className="ops-note">{!valid ? (owes > 0 ? `The family owes ${formatRM(owes)}. Anything more is kept as credit.` : "Nothing is owed. Money taken now is kept as credit for the next invoice.")
      : `${covered.length ? `Oldest months first: ${covered.join(", then ")}. ` : ""}${after > 0 ? `${formatRM(after)} will still be owed.` : owes > 0 ? "Clears everything owed." : ""}`}</p>
    {extra > 0 && <div className="ops-banner" data-tone="warning"><div className="grid gap-2 w-full text-sm">
      <span><strong>{formatRM(extra)} more than is owed.</strong> It is kept as credit and used on the next invoice.</span>
      {children.length > 1
        ? <label className="ops-label">Whose credit?<select name="creditStudentId" className="ops-field" value={creditChild} onChange={e => setCreditChild(e.target.value)}>{children.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        : <input type="hidden" name="creditStudentId" value={creditChild} />}
    </div></div>}

    <div className="ops-label"><span id="ctr-method">Paid by</span>
      <div className="ops-method" role="radiogroup" aria-labelledby="ctr-method">
        {METHODS.map(m => <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => pick(m)}>{m}</button>)}
        <select aria-label="Other payment method" className="ops-field ops-method-more" data-on={(MORE_METHODS as readonly string[]).includes(method) || undefined} value={(MORE_METHODS as readonly string[]).includes(method) ? method : ""} onChange={e => e.target.value && pick(e.target.value)}>
          <option value="">More…</option>{MORE_METHODS.map(m => <option key={m}>{m}</option>)}</select>
      </div>
    </div>

    {otherDate ? <label className="ops-label">Date received<DatePicker label="Date received" name="receivedAt" defaultValue={today} required /></label>
      : <p className="ctr-date"><input type="hidden" name="receivedAt" value={today} /><span>Received</span><strong>Today, {formatDateShort(today)}</strong><button type="button" className="ops-link text-xs" onClick={() => setOtherDate(true)}>Another day</button></p>}

    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-brand" checked={teacherTook} onChange={e => { setTeacherTook(e.target.checked); if (!e.target.checked) setHolder("CENTRE"); }} />A teacher took this money in class</label>
    {teacherTook ? <div className="grid gap-3">
      <label className="ops-label">Who has the money now?<select name="holder" className="ops-field" value={holder} onChange={e => setHolder(e.target.value)}><option value="CENTRE">The centre (already handed over)</option><option value="TEACHER">The teacher still has it</option></select></label>
      <label className="ops-label">Which teacher?<select name="teacherId" className="ops-field" defaultValue="" required><option value="">Choose a teacher</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    </div> : <><input type="hidden" name="holder" value="CENTRE" /><input type="hidden" name="teacherId" value="" /></>}
    <details><summary className="ops-note cursor-pointer">Add a reference or note</summary><label className="ops-label mt-2">Reference<input name="reference" className="ops-field" maxLength={250} placeholder="e.g. DuitNow ref or cash book no." /></label></details>

    {state.status === "error" && <p role="alert" className="ops-error">{state.message}</p>}
    <div className="ctr-actions">
      <button className="ops-button-primary ctr-take" disabled={!valid || pending}>{pending ? "Saving…" : `Take ${valid ? formatRM(value) : "payment"}`}</button>
      <p className="ops-note">The family gets one receipt. Pressing Take again won’t record it twice.</p>
    </div>
  </form>;
}
