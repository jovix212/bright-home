"use client";

import { useState } from "react";

/**
 * On phones, a page's filter form folds behind one "Filters" button so the list
 * starts near the top; `active` says how many filters are set. Wider screens
 * always show the form and never see the button (globals.css).
 */
export function PhoneFilters({ active = 0, children }: { active?: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="bh-phone-filters" data-open={open}>
    <button type="button" className="bh-phone-filters-toggle ops-button-secondary" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M3 5h18M6 12h12M10 19h4" /></svg>
      <span>{open ? "Hide filters" : "Filters"}</span>
      {active > 0 && <span className="bh-phone-filters-count">{active}</span>}
    </button>
    <div className="bh-phone-filters-body">{children}</div>
  </div>;
}
