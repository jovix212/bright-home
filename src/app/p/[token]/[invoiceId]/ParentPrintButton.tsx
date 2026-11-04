"use client";
export function ParentPrintButton() {
  return <button type="button" onClick={() => window.print()}>Save as PDF / Print</button>;
}
