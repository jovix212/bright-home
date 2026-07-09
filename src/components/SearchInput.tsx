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
    <input
      type="text"
      placeholder={placeholder}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      className="w-full px-3 py-2 rounded-lg border border-border focus:border-brand
                 focus:outline-none focus:ring-2 focus:ring-brand/20 text-sm transition"
    />
  );
}
