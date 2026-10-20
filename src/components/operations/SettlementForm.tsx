"use client";
import { useState } from "react";
import { ActionForm } from "./ActionForm";
import { DatePicker } from "@/components/form/DatePicker";
import { settleTeacherStatement } from "@/app/actions/teachers";
import { formatRM } from "@/lib/format";
import { roundMoney } from "@/lib/teacher-calculation";
export function SettlementForm({ statementId, payable, held, date, requestKey }: { statementId: string; payable: number; held: number; date: string; requestKey: string }) {
  const [offset, setOffset] = useState(String(Math.min(payable, Math.max(0, held))));
  const n = Number(offset), valid = offset !== "" && Number.isFinite(n) && n >= 0 && n <= held && n <= payable;
  return <ActionForm action={settleTeacherStatement} submit="Record completed payout">
    <input type="hidden" name="statementId" value={statementId} /><input type="hidden" name="requestKey" value={requestKey} />
    <div className="ops-form-grid"><label className="ops-label">Deduct funds still held (RM)<input className="ops-field" type="number" name="offset" min="0" max={Math.min(payable, held)} step="0.01" required value={offset} onChange={e => setOffset(e.target.value)} /></label><label className="ops-label">Payout date<DatePicker label="Teacher payout date" name="date" defaultValue={date} required /></label></div>
    <div className="rounded-lg bg-[var(--surface-soft)] p-4 space-y-2 text-sm"><div className="flex justify-between"><span>Pay teacher</span><strong>{valid ? formatRM(roundMoney(payable - n)) : "Check offset"}</strong></div><div className="flex justify-between text-muted"><span>Teacher still needs to hand over</span><span>{valid ? formatRM(roundMoney(held - n)) : "—"}</span></div></div>
    <label className="ops-label">Bank / cash reference<input className="ops-field" name="reference" required maxLength={250} placeholder="Reference for this completed payout" /></label>
    <label className="flex items-start gap-2 text-sm"><input name="confirm" value="yes" type="checkbox" required className="mt-1" />I have checked the offset and completed any remaining payment to the teacher.</label>
  </ActionForm>;
}
