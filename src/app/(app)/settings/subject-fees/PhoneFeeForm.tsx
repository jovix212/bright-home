"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveFeeMatrix } from "@/app/actions/fee-plans";

const LEVELS = [...Array.from({ length: 6 }, (_, i) => `Standard ${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `Form ${i + 1}`)];

/**
 * Phones get one fee at a time instead of the wide grid: pick the subject and
 * level, enter the monthly fee, save. It uses the same save as the grid, so
 * the change is dated and recorded in the price history.
 */
export function PhoneFeeForm({ subjects, initialMonth }: { subjects: { id: string; name: string }[]; initialMonth: string }) {
  const router = useRouter();
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [level, setLevel] = useState("");
  const [amount, setAmount] = useState("");
  const [month, setMonth] = useState(initialMonth);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function save(event: React.FormEvent) {
    event.preventDefault();
    setError(""); setMessage("");
    startTransition(async () => {
      const result = await saveFeeMatrix({ month, cells: [{ subjectId, level, amount: Number(amount) }], reason });
      if (result.error) { setError(result.error); return; }
      const name = subjects.find(s => s.id === subjectId)?.name ?? "Subject";
      setMessage(`${name} · ${level}: RM ${Number(amount).toLocaleString("en-MY")} a month from ${month}.`);
      setAmount(""); setReason(""); router.refresh();
    });
  }
  return <form method="post" onSubmit={save} className="ops-card p-5 space-y-4">
    <div><h2 className="text-base font-semibold">Set one fee</h2><p className="ops-note mt-1">Choose the subject and level, then the monthly fee. It applies from the month you pick; earlier months keep their old fee.</p></div>
    <label className="ops-label">Subject<select className="ops-field" value={subjectId} onChange={e => setSubjectId(e.target.value)} required>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="ops-label">Level<select className="ops-field" value={level} onChange={e => setLevel(e.target.value)} required><option value="" disabled>Choose a level</option>{LEVELS.map(l => <option key={l}>{l}</option>)}</select></label>
    <label className="ops-label">Monthly fee (RM)<input className="ops-field" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} required /></label>
    <label className="ops-label">From month<input className="ops-field" type="month" value={month} onChange={e => setMonth(e.target.value)} required /></label>
    <label className="ops-label">Reason (optional)<input className="ops-field" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="e.g. New fee for 2027" /></label>
    {error && <p role="alert" className="ops-error">{error}</p>}
    {message && <p role="status" className="text-sm text-[var(--success)]">{message}</p>}
    <button className="ops-button-primary w-full" disabled={pending || !subjectId || !level || amount === ""}>{pending ? "Saving…" : "Save fee"}</button>
  </form>;
}
