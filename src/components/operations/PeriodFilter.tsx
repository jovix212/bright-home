"use client";
import { MonthYearPicker } from "@/components/form/DatePicker";
export function PeriodFilter({ month, fields = {} }: { month: string; fields?: Record<string, string> }) {
  return <form className="flex flex-wrap items-end gap-3 bh-no-print" method="get">
    {Object.entries(fields).map(([name, value]) => <input key={name} name={name} value={value} type="hidden" />)}
    <label className="ops-label">Month<MonthYearPicker name="month" label="Reporting month" defaultValue={month} required /></label>
    <button className="ops-button-secondary">View month</button>
  </form>;
}
