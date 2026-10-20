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
    <div className="flex w-full flex-wrap items-end gap-3">
      <label className="block w-full min-w-0 sm:w-56 text-[11px] text-muted">From
        <DatePicker label="From" value={fromValue} onChange={setFromValue} className="mt-1 w-full" />
      </label>
      <label className="block w-full min-w-0 sm:w-56 text-[11px] text-muted">To
        <DatePicker label="To" value={toValue} onChange={setToValue} className="mt-1 w-full" />
      </label>
      <button type="button" onClick={() => apply(fromValue, toValue)} className="h-9 px-4 text-xs font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition">
        Apply
      </button>
      {(fromValue || toValue) && (
        <button
          type="button"
          onClick={() => {
            setFromValue("");
            setToValue("");
            apply("", "");
          }}
          className="h-9 px-4 text-xs text-[var(--muted)] hover:text-[var(--foreground)] rounded-lg border border-border transition"
        >
          Clear
        </button>
      )}
    </div>
  );
}
