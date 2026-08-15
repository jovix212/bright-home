"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

function compactDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return match ? `${match[3]}${match[2]}${match[1].slice(2)}` : "";
}

function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function OutreachDateRangeFilter({
  from,
  to,
  canExport,
}: {
  from: string;
  to: string;
  canExport: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [fromValue, setFromValue] = useState(from);
  const [toValue, setToValue] = useState(to);

  function applyFilter() {
    const params = new URLSearchParams(searchParams.toString());
    if (fromValue) params.set("from", fromValue);
    else params.delete("from");
    if (toValue) params.set("to", toValue);
    else params.delete("to");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  function clearFilter() {
    setFromValue("");
    setToValue("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("from");
    params.delete("to");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  const fallback = todayISO();
  const label = `${compactDate(fromValue || fallback)}_${compactDate(toValue || fallback)}`;
  const exportParams = new URLSearchParams();
  if (fromValue) exportParams.set("from", fromValue);
  if (toValue) exportParams.set("to", toValue);
  const query = searchParams.get("q") ?? "";
  const status = searchParams.get("status") ?? "";
  if (query) exportParams.set("q", query);
  if (status) exportParams.set("status", status);
  exportParams.set("label", label);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-2 h-10 rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] px-3">
        <label className="text-xs text-[var(--muted)] shrink-0">From</label>
        <input
          type="date"
          value={fromValue}
          onChange={(event) => setFromValue(event.target.value)}
          className="text-sm bg-transparent outline-none text-[var(--foreground)] cursor-pointer"
        />
        <span className="text-[var(--muted-soft)] text-xs">—</span>
        <label className="text-xs text-[var(--muted)] shrink-0">To</label>
        <input
          type="date"
          value={toValue}
          onChange={(event) => setToValue(event.target.value)}
          className="text-sm bg-transparent outline-none text-[var(--foreground)] cursor-pointer"
        />
      </div>

      <button onClick={applyFilter} className="h-10 px-4 text-sm font-medium rounded-xl bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
        Filter
      </button>

      {(fromValue || toValue) && (
        <button onClick={clearFilter} className="h-10 px-4 text-sm text-[var(--muted)] hover:text-[var(--foreground)] rounded-xl ring-1 ring-[var(--border)] transition">
          Clear
        </button>
      )}

      <div className="flex-1" />

      {canExport && (
        <a
          href={`/api/outreach/export?${exportParams.toString()}`}
          download
          className="flex items-center gap-1.5 h-10 px-4 text-sm font-medium rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] text-[var(--foreground)] transition"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Export Excel
        </a>
      )}
    </div>
  );
}
