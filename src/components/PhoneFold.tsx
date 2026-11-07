"use client";

import { useState } from "react";

/**
 * Long detail (such as every student behind a total) folds on phones behind one
 * button; wider screens always show it and never see the button (globals.css).
 */
export function PhoneFold({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="bh-phone-fold" data-open={open}>
    <button type="button" className="bh-phone-fold-toggle" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span>{open ? "Hide" : label}</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} /></svg>
    </button>
    <div className="bh-phone-fold-body">{children}</div>
  </div>;
}
