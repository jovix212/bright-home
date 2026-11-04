"use client";
import { useRef, type ReactNode } from "react";

/** A GET filter form whose dropdowns apply at once. Text search still waits for Enter,
 *  because submitting mid-typing reloads the page and loses the cursor. */
export function AutoSubmitForm({ children, className }: { children: ReactNode; className?: string }) {
  const form = useRef<HTMLFormElement>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submit = (delay: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => form.current?.requestSubmit(), delay);
  };
  return <form ref={form} method="get" className={className}
    onChange={event => { if (event.target instanceof HTMLSelectElement) submit(0); }}>
    {children}
  </form>;
}
