"use client";
import { DatePicker } from "@/components/form/DatePicker";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

export function OutreachStatsFilter({ from, to }: { from: string; to: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [fromValue, setFromValue] = useState(from);
  const [toValue, setToValue] = useState(to);

  function apply(nextFrom: string, nextTo: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (nextFrom) params.set("ofrom", nextFrom);
    else params.delete("ofrom");
    if (nextTo) params.set("oto", nextTo);
    else params.delete("oto");
    router.push(`/?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-[var(--surface)] px-3 py-2 py-1.5">
        <label className="text-[11px] text-[var(--muted)] shrink-0">From</label>
        <DatePicker label="From" value={fromValue} onChange={setFromValue} className="w-56" />
        <span className="text-[var(--muted-soft)] text-xs">—</span>
        <label className="text-[11px] text-[var(--muted)] shrink-0">To</label>
        <DatePicker label="To" value={toValue} onChange={setToValue} className="w-56" />
      </div>
      <button onClick={() => apply(fromValue, toValue)} className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
        Apply
      </button>
      {(fromValue || toValue) && (
        <button
          onClick={() => {
            setFromValue("");
            setToValue("");
            apply("", "");
          }}
          className="px-3 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--foreground)] rounded-lg border border-border transition"
        >
          Clear
        </button>
      )}
    </div>
  );
}
