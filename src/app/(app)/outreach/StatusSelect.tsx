"use client";

import { useState, useTransition } from "react";
import {
  OUTREACH_STATUSES,
  outreachStatusLabel,
  outreachStatusStyle,
} from "@/lib/outreach";
import { updateOutreachStatus } from "@/app/actions/outreach";

export function StatusSelect({
  id,
  status,
  canEdit = true,
}: {
  id: string;
  status: string;
  canEdit?: boolean;
}) {
  const [current, setCurrent] = useState(status);
  const [lastProp, setLastProp] = useState(status);
  const [pending, startTransition] = useTransition();

  if (status !== lastProp && !pending) {
    setLastProp(status);
    setCurrent(status);
  }

  const currentStyle = outreachStatusStyle(current);
  const sharedStyle = {
    backgroundColor: currentStyle.bg,
    color: currentStyle.fg,
    border: `1px solid ${currentStyle.border}`,
  };

  if (!canEdit) {
    return (
      <span className="inline-flex text-[11px] font-medium rounded-full px-2.5 py-1" style={sharedStyle}>
        {outreachStatusLabel(current)}
      </span>
    );
  }

  function onChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const next = event.target.value;
    const previous = current;
    setCurrent(next);
    startTransition(async () => {
      const result = await updateOutreachStatus(id, next);
      if (!result.ok) setCurrent(previous);
    });
  }

  return (
    <select
      value={current}
      onChange={onChange}
      disabled={pending}
      aria-label="Change status"
      className="text-[11px] font-medium rounded-full pl-2.5 pr-6 py-1 cursor-pointer appearance-none transition disabled:opacity-60"
      style={{
        ...sharedStyle,
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundPosition: "right 0.5rem center",
        backgroundRepeat: "no-repeat",
        fieldSizing: "content" as React.CSSProperties["fieldSizing"],
        minWidth: "5rem",
      }}
    >
      {OUTREACH_STATUSES.map((item) => (
        <option key={item} value={item} style={{ background: "var(--surface)", color: "var(--foreground)" }}>
          {outreachStatusLabel(item)}
        </option>
      ))}
    </select>
  );
}
