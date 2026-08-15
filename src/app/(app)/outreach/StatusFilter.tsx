"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  OUTREACH_STATUSES,
  outreachStatusLabel,
  outreachStatusStyle,
} from "@/lib/outreach";

export function StatusFilter({ status }: { status: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentStyle = status ? outreachStatusStyle(status) : null;

  function onChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const params = new URLSearchParams(searchParams.toString());
    if (event.target.value) params.set("status", event.target.value);
    else params.delete("status");
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <select
      value={status}
      onChange={onChange}
      aria-label="Filter by status"
      className="w-full lg:w-auto h-10 text-sm rounded-xl ring-1 px-3 pr-8 cursor-pointer appearance-none transition outline-none focus:ring-2 focus:ring-[var(--brand)]"
      style={{
        backgroundColor: currentStyle ? currentStyle.bg : "var(--surface)",
        color: currentStyle ? currentStyle.fg : "var(--foreground)",
        borderColor: currentStyle ? currentStyle.border : "var(--border)",
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundPosition: "right 0.65rem center",
        backgroundRepeat: "no-repeat",
      }}
    >
      <option value="" style={{ background: "var(--surface)", color: "var(--foreground)" }}>
        All statuses
      </option>
      {OUTREACH_STATUSES.map((item) => (
        <option key={item} value={item} style={{ background: "var(--surface)", color: "var(--foreground)" }}>
          {outreachStatusLabel(item)}
        </option>
      ))}
    </select>
  );
}
