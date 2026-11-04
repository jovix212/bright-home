"use client";
import { useRef } from "react";
import { MonthYearPicker } from "@/components/form/DatePicker";

/** Choosing a month opens it straight away; the button stays for keyboard users
 *  who prefer to confirm, and for the moment before the page is interactive. */
export function PeriodFilter({ month, fields = {} }: { month: string; fields?: Record<string, string> }) {
  const form = useRef<HTMLFormElement>(null);
  return <form ref={form} className="flex flex-wrap items-end gap-3 bh-no-print" method="get">
    {Object.entries(fields).map(([name, value]) => <input key={name} name={name} value={value} type="hidden" />)}
    <label className="ops-label">Month<MonthYearPicker name="month" label="Reporting month" defaultValue={month} required
      onChange={value => { if (value && value !== month) setTimeout(() => form.current?.requestSubmit(), 0); }} /></label>
    <button className="ops-button-secondary">View month</button>
  </form>;
}
