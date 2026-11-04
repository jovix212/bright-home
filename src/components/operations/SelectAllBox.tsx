"use client";
import { useRef } from "react";

/** Ticks or clears every checkbox with the given name in the same form. */
export function SelectAllBox({ name, label }: { name: string; label: string }) {
  const box = useRef<HTMLInputElement>(null);
  return <input ref={box} type="checkbox" aria-label={label} className="h-4 w-4 accent-brand" onChange={event => {
    const form = box.current?.form;
    form?.querySelectorAll<HTMLInputElement>(`input[type="checkbox"][name="${name}"]`).forEach(input => { if (!input.disabled) input.checked = event.target.checked; });
  }} />;
}
