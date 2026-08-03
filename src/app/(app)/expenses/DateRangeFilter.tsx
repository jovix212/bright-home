"use client";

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

  function applyFilter() {
    const params = new URLSearchParams(searchParams.toString());
    if (fromVal) params.set("from", fromVal); else params.delete("from");
    if (toVal) params.set("to", toVal); else params.delete("to");
    router.push(`${pathname}?${params.toString()}`);
  }

  function clearFilter() {
    setFromVal("");
    setToVal("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("from");
    params.delete("to");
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
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-2 h-10 rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] px-3">
        <label className="text-xs text-[var(--muted)] shrink-0">From</label>
        <input
          type="date"
          value={fromVal}
          onChange={(e) => setFromVal(e.target.value)}
          className="text-sm bg-transparent outline-none text-[var(--foreground)] cursor-pointer"
        />
        <span className="text-[var(--muted-soft)] text-xs">—</span>
        <label className="text-xs text-[var(--muted)] shrink-0">To</label>
        <input
          type="date"
          value={toVal}
          onChange={(e) => setToVal(e.target.value)}
          className="text-sm bg-transparent outline-none text-[var(--foreground)] cursor-pointer"
        />
      </div>

      <button
        onClick={applyFilter}
        className="h-10 px-4 text-sm font-medium rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition shrink-0"
      >
        Filter
      </button>

      {hasFilter && (
        <button
          onClick={clearFilter}
          className="h-10 px-4 text-sm text-[var(--muted)] hover:text-[var(--foreground)] rounded-xl ring-1 ring-[var(--border)] transition shrink-0"
        >
          Clear
        </button>
      )}

      <div className="flex-1" />

      {canExport && (
      <a
        href={exportUrl}
        download
        className="flex items-center gap-1.5 h-10 px-4 text-sm font-medium rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[var(--foreground)] transition shrink-0"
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
