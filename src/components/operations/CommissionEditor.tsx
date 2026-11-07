"use client";
import { useState } from "react";
import { effective } from "@/lib/teacher-calculation";
import { ActionForm } from "./ActionForm";
import { ContextActionForm } from "./ContextActionForm";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { saveTeacherRates, saveTeacherRatesInPlace } from "@/app/actions/teachers";
type Rule = { feePlanId: string; effectiveMonth: string; mode: string; value: number };
type Recovery = { onSuccess: (result: { teacherId: string; effectiveMonth: string }) => void; onDirtyChange: (dirty: boolean) => void; onPendingChange: (pending: boolean) => void };
export function CommissionEditor({ teacherId, month, plans, rules, recovery }: { teacherId: string; month: string; plans: { id: string; subject: string; level: string; fee: number | null }[]; rules: Rule[]; recovery?: Recovery }) {
  const [selected, setSelected] = useState<string[]>([]), [edits, setEdits] = useState<Record<string, { mode: string; value: string }>>({});
  const [ruleMonth, setRuleMonth] = useState(month), [bulkMode, setBulkMode] = useState("PERCENT"), [bulkValue, setBulkValue] = useState("");
  const [q, setQ] = useState(""); const filtered = plans.filter(p => `${p.subject} ${p.level}`.toLowerCase().includes(q.toLowerCase()));
  function edit(id: string, field: "mode" | "value", value: string) {
    const old = effective(rules.filter(r => r.feePlanId === id), ruleMonth);
    setEdits(prev => ({ ...prev, [id]: { mode: prev[id]?.mode ?? old?.mode ?? "PERCENT", value: prev[id]?.value ?? (old ? String(old.value) : ""), [field]: value } }));
  }
  const changed = Object.entries(edits).filter(([, v]) => v.value !== "").map(([feePlanId, v]) => ({ feePlanId, mode: v.mode, value: Number(v.value) }));
  const fields = <>
    <input type="hidden" name="teacherId" value={teacherId} /><input type="hidden" name="rates" value={JSON.stringify(changed)} />
    <div className="flex flex-wrap items-end gap-3">{recovery ? <><input type="hidden" name="effectiveMonth" value={month} /><p className="ops-note">Effective from {month}. Choose a different assignment month before opening this editor to add a later rule.</p></> : <label className="ops-label">Effective from<MonthYearPicker label="Commission effective month" name="effectiveMonth" value={ruleMonth} onChange={setRuleMonth} required /></label>}<label className="ops-label flex-1 min-w-40">Find subject / form<input className="ops-field" value={q} onChange={e => setQ(e.target.value)} placeholder="Search subjects or forms" /></label></div>
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--surface-soft)] p-3 text-sm">
      <span>{selected.length} selected</span><select aria-label="Bulk commission type" className="ops-field !w-auto" value={bulkMode} onChange={e => setBulkMode(e.target.value)}><option value="PERCENT">Percentage</option><option value="FIXED">RM per student</option></select>
      <input aria-label="Bulk commission value" type="number" min="0" step="0.01" max={bulkMode === "PERCENT" ? "100" : undefined} className="ops-field !w-24" value={bulkValue} onChange={e => setBulkValue(e.target.value)} />
      <button type="button" className="ops-button-secondary" disabled={!selected.length || !bulkValue} onClick={() => setEdits(prev => ({ ...prev, ...Object.fromEntries(selected.map(id => [id, { mode: bulkMode, value: bulkValue }])) }))}>Fill selected rows</button>
    </div>
    <div className="ops-scroll"><table className="ops-table min-w-[560px] ops-table-stack"><thead><tr><th><input type="checkbox" aria-label="Select all filtered subject rules" checked={Boolean(filtered.length) && filtered.every(p => selected.includes(p.id))} onChange={e => setSelected(e.target.checked ? filtered.map(p => p.id) : [])} /></th><th>Subject / form</th><th>Normal fee</th><th>Teacher earns</th><th>Value</th></tr></thead><tbody>{filtered.map(p => {
      const old = effective(rules.filter(r => r.feePlanId === p.id), ruleMonth), row = edits[p.id] ?? { mode: old?.mode ?? "PERCENT", value: old ? String(old.value) : "" };
      return <tr key={p.id}><td><input type="checkbox" aria-label={`Select ${p.subject} ${p.level}`} checked={selected.includes(p.id)} onChange={e => setSelected(prev => e.target.checked ? [...prev, p.id] : prev.filter(id => id !== p.id))} /></td><td className="font-medium">{p.subject}<span className="block text-xs text-muted">{p.level}</span></td><td className="whitespace-nowrap">{p.fee === null ? "No fee set" : `RM ${p.fee.toFixed(2)}`}</td><td><select aria-label={`${p.subject} ${p.level} commission type`} className="ops-field" value={row.mode} onChange={e => edit(p.id, "mode", e.target.value)}><option value="PERCENT">% of normal fee</option><option value="FIXED">RM per student</option></select></td><td><input aria-label={`${p.subject} ${p.level} commission value`} className="ops-field !w-28" type="number" min="0" max={row.mode === "PERCENT" ? "100" : undefined} step="0.01" value={row.value} onChange={e => edit(p.id, "value", e.target.value)} placeholder="Not set" /></td></tr>;
    })}{!filtered.length && <tr><td colSpan={5} className="ops-empty">No matching subject fees.</td></tr>}</tbody></table></div>
    <p className="ops-note">Percentage uses the normal subject fee before discounts. Each new effective month preserves the earlier rule. Only edited rows are saved.</p>
  </>;
  const submit = `Save ${changed.length || ""} commission rule${changed.length === 1 ? "" : "s"}`;
  return recovery ? <ContextActionForm action={saveTeacherRatesInPlace} editorLayout submitDisabled={!changed.length} submit={submit} {...recovery}>{() => fields}</ContextActionForm> : <ActionForm action={saveTeacherRates} submitDisabled={!changed.length} submit={submit}>{fields}</ActionForm>;
}
