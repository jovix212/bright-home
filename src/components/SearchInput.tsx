"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export function SearchInput({ placeholder = "Search…" }: { placeholder?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(searchParams.get("q") ?? "");

  useEffect(() => {
    if (value === (searchParams.get("q") ?? "")) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams);
      if (value) {
        params.set("q", value);
        params.set("page", "1");
      } else {
        params.delete("q");
        params.delete("page");
      }
      router.replace(`?${params.toString()}`);
    }, 300);

    return () => clearTimeout(timer);
  }, [value, searchParams, router]);

  return (
    // h-10 matches every other control on a filter row (date range, Filter,
    // Export). Without a fixed height these line up by content, and a native
    // date input is intrinsically taller than a text input, so the row
    // staggers. Radius and ring treatment are shared for the same reason.
    <input
      type="text"
      placeholder={placeholder}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      className="w-full h-10 px-3 rounded-xl bg-[var(--surface)] text-[var(--foreground)]
                 ring-1 ring-[var(--border)] focus:ring-2 focus:ring-brand
                 focus:outline-none text-sm transition"
    />
  );
}
