"use client";
import { DatePicker } from "@/components/form/DatePicker";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

export function DateRangeFilter({
  from,
  to,
  canExport = true,
}: {
  from: string;
  to: string;
  canExport?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Track input values in state so the export URL always reflects what's typed
  const [fromVal, setFromVal] = useState(from);
  const [toVal, setToVal] = useState(to);

  function applyFilter(nextFrom = fromVal, nextTo = toVal) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextFrom) params.set("from", nextFrom); else params.delete("from");
    if (nextTo) params.set("to", nextTo); else params.delete("to");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  // One-click ranges for the questions staff usually ask.
  function quickRange(offset: number) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const d = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + offset, 1);
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, "0");
    const last = new Date(y, d.getMonth() + 1, 0).getDate();
    const nextFrom = `${y}-${m}-01`, nextTo = `${y}-${m}-${String(last).padStart(2, "0")}`;
    setFromVal(nextFrom); setToVal(nextTo); applyFilter(nextFrom, nextTo);
  }

  function clearFilter() {
    setFromVal("");
    setToVal("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("from");
    params.delete("to");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  // Format DDMMYY for the export filename
  function toDDMMYY(iso: string) {
    if (!iso) return "";
    const d = new Date(iso);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yy = String(d.getFullYear()).slice(2);
    return `${dd}${mm}${yy}`;
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  const fromCode = toDDMMYY(fromVal || todayISO());
  const toCode = toDDMMYY(toVal || todayISO());
  const fileLabel = `${fromCode}_${toCode}`;

  // Carry the active search through, so the spreadsheet contains exactly the
  // rows the table is showing rather than the whole ledger.
  const exportParams = new URLSearchParams();
  if (fromVal) exportParams.set("from", fromVal);
  if (toVal) exportParams.set("to", toVal);
  const activeQuery = searchParams.get("q") ?? "";
  if (activeQuery) exportParams.set("q", activeQuery);
  exportParams.set("label", fileLabel);

  const exportUrl = `/api/expenses/export?${exportParams.toString()}`;
  const hasFilter = !!(fromVal || toVal);

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="w-full sm:w-56 text-xs font-medium text-muted">From date
        <DatePicker label="From" value={fromVal} onChange={setFromVal} className="w-full mt-1.5" />
      </label>
      <label className="w-full sm:w-56 text-xs font-medium text-muted">To date
        <DatePicker label="To" value={toVal} onChange={setToVal} className="w-full mt-1.5" />
      </label>

      <button type="button" onClick={() => applyFilter()} className="ops-button-secondary h-10 shrink-0">Show these dates</button>
      <button type="button" onClick={() => quickRange(0)} className="ops-button-secondary h-10 shrink-0">This month</button>
      <button type="button" onClick={() => quickRange(-1)} className="ops-button-secondary h-10 shrink-0">Last month</button>

      {hasFilter && (
        <button
          type="button"
          onClick={clearFilter}
          className="h-10 px-4 text-sm text-[var(--muted)] hover:text-[var(--foreground)] rounded-lg ring-1 ring-[var(--border)] transition shrink-0"
        >
          Clear
        </button>
      )}

      <div className="hidden sm:block flex-1" />

      {canExport && (
      <a
        href={exportUrl}
        download
        className="flex items-center gap-1.5 h-10 px-4 text-sm font-medium rounded-lg ring-1 ring-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[var(--foreground)] transition shrink-0"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/>
          <polyline points="7 10 12 15 17 10"/>
          <line x1="12" y1="15" x2="12" y2="3"/>
        </svg>
        Export Excel
      </a>
      )}
    </div>
  );
}
