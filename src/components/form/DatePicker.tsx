"use client";

import { useState, type SelectHTMLAttributes } from "react";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
type Props = {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  /** Dates that can only be in the past, such as a date of birth: no future years, and no month chosen until someone picks one. */
  past?: boolean;
};

function PeriodPicker({ label, name, value, defaultValue = "", onChange, required = false, disabled, className = "", date, past = false }: Props & { date: boolean }) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const [internal, setInternal] = useState(defaultValue);
  const [draftYear, setDraftYear] = useState(today.slice(0, 4));
  const [draftMonth, setDraftMonth] = useState(past ? "" : today.slice(5, 7));
  const selected = value ?? internal;
  const year = selected.slice(0, 4) || draftYear;
  const month = selected.slice(5, 7) || (date ? draftMonth : "");
  const day = date ? selected.slice(8, 10) : "";
  // Birth dates go back to 1900; working dates (pay months, classes, expenses) from 2000 to five years ahead.
  const first = past ? 1900 : 2000, last = Number(today.slice(0, 4)) + (past ? 0 : 5);
  const years = [...new Set([...Array.from({ length: last - first + 1 }, (_, i) => first + i), Number(year)])].sort((a, b) => b - a);
  const days = month ? new Date(Number(year), Number(month), 0).getDate() : 31;

  function update(y: string, m: string, d: string) {
    setDraftYear(y); if (m) setDraftMonth(m);
    const maxDay = m ? new Date(Number(y), Number(m), 0).getDate() : 31;
    const next = !m || (date && !d) ? "" : `${y}-${m}${date ? `-${String(Math.min(Number(d), maxDay)).padStart(2, "0")}` : ""}`;
    if (value === undefined) setInternal(next);
    onChange?.(next);
  }
  return <div role="group" aria-label={`${label} picker`} className={`bh-period-picker flex min-w-0 w-full ${date ? "max-w-72" : "max-w-56"} items-center border border-border-strong bg-surface focus-within:ring-2 focus-within:ring-brand/30 ${className}`}>
    {name && <input type="hidden" name={name} value={selected} />}
    {date && <PickerSelect aria-label={`${label} day`} value={day} required={required} disabled={disabled} onChange={e => update(year, month, e.target.value)} className="w-14 shrink-0"><option value="" disabled={required}>Day</option>{Array.from({ length: days }, (_, i) => String(i + 1).padStart(2, "0")).map(d => <option key={d} value={d}>{Number(d)}</option>)}</PickerSelect>}
    <PickerSelect aria-label={`${label} month`} value={month} required={required} disabled={disabled} onChange={e => update(year, e.target.value, day)} className={`flex-1 border-r border-border ${date ? "border-l" : ""}`}><option value="" disabled={required}>Month</option>{MONTHS.map((m, i) => <option key={m} value={String(i + 1).padStart(2, "0")}>{date ? m.slice(0, 3) : m}</option>)}</PickerSelect>
    <PickerSelect aria-label={`${label} year`} value={year} disabled={disabled} onChange={e => update(e.target.value, month, day)} className={`${date ? "w-18" : "w-20"} shrink-0`}>{years.map(y => <option key={y} value={y}>{y}</option>)}</PickerSelect>
    {!required && selected && <button type="button" disabled={disabled} onClick={() => update(year, "", "")} aria-label={`Clear ${label}`} className="px-2 text-muted hover:text-foreground">×</button>}
  </div>;
}

export function MonthYearPicker(props: Props) { return <PeriodPicker {...props} date={false} />; }
export function DatePicker(props: Props) { return <PeriodPicker {...props} date />; }

function PickerSelect({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <div className={`relative min-w-0 ${className}`}>
    <select {...props} className="w-full min-w-0 appearance-none bg-transparent pl-2 pr-5 py-2 text-sm text-foreground outline-none disabled:opacity-50 cursor-pointer" />
    <svg aria-hidden="true" className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-muted" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m4 6 4 4 4-4" /></svg>
  </div>;
}
