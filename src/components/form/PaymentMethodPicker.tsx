"use client";
import { useState } from "react";

// Leo, 28 Nov: Cash, Bank transfer, QR (DuitNow / TNG), Other — and Other must say what it was.
// Older payments keep the method they were saved with (DuitNow, TNG, Online banking).
export const PAYMENT_METHODS = ["Cash", "Bank transfer", "QR (DuitNow / TNG)", "Other"] as const;

/** The four method buttons plus, for Other, a required "how was it paid" box. Posts `method`. */
export function PaymentMethodPicker({ id, method, onPick }: { id: string; method: string; onPick: (method: string) => void }) {
  const [detail, setDetail] = useState("");
  const other = method === "Other";
  return <div className="ops-label"><span id={id}>Paid by</span>
    <input type="hidden" name="method" value={other ? (detail.trim() ? `Other – ${detail.trim()}` : "") : method} />
    <div className="ops-method" role="radiogroup" aria-labelledby={id}>
      {PAYMENT_METHODS.map(m => <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => onPick(m)}>{m}</button>)}
    </div>
    {other && <input className="ops-field mt-2" required maxLength={80} value={detail} onChange={e => setDetail(e.target.value)} aria-label="How was it paid?" placeholder="How was it paid? e.g. cheque, Boost" />}
  </div>;
}
