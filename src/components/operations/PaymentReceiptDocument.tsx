import { formatBillingMonth, formatRM, formatDateShort } from "@/lib/format";
import type { PaymentReceipt } from "@/lib/payment-receipt";

type Org = { name: string; address: string; phone: string; email: string; logoUrl?: string | null };

/** The payment receipt, shared by the staff page and the parent link. Layout unchanged from the original staff receipt. */
export function PaymentReceiptDocument({ receipt, org }: { receipt: PaymentReceipt; org: Org }) {
  const several = receipt.students.length > 1;
  return <article className="bh-print-area bh-paper ops-report ops-card p-6 sm:p-10 space-y-6 max-w-3xl mx-auto">
    <header className="flex items-start gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- a data: URL logo, printed as uploaded */}
      {org.logoUrl ? <img src={org.logoUrl} alt="" style={{ width: 110, height: 80, objectFit: "contain", objectPosition: "left center", flexShrink: 0 }} /> : null}
      <div className="min-w-0"><p className="text-lg font-semibold">{org.name}</p><p className="ops-note whitespace-pre-line">{org.address}</p><p className="ops-note">{[org.phone, org.email].filter(Boolean).join(" · ")}</p></div>
    </header>
    <div className="flex flex-wrap justify-between gap-4 border-y border-border py-5">
      <div><h1 className="text-2xl font-semibold">Payment receipt</h1><p className="ops-note mt-2">Receipt no. {receipt.number}</p></div>
      <div className="text-sm"><p>{formatDateShort(receipt.receivedAt)}</p><p className="mt-1">Paid by {receipt.paidBy}</p></div>
    </div>
    <div className="text-sm space-y-1">
      <p className="font-semibold">{receipt.parentName}</p>
      <p>{receipt.parentPhone}</p>
      <p>For {receipt.students.map(s => s.schoolLevel ? `${s.name} (${s.schoolLevel})` : s.name).join(", ")}</p>
    </div>
    <div><p className="ops-metric-label">Amount received</p><p className="text-3xl font-semibold mt-2">{formatRM(receipt.total)}</p></div>
    <div className="ops-scroll"><table className="ops-table ops-table-stack">
      <thead><tr>{several && <th>Child</th>}<th>Fees for</th><th>Invoice</th><th>Amount (RM)</th></tr></thead>
      <tbody>
        {receipt.lines.map(l => <tr key={l.id}>{several && <td>{l.studentName}</td>}<td>{l.invoice.billingMonth ? formatBillingMonth(l.invoice.billingMonth, l.invoice.issueDate) : "Other charges"}</td><td>#{l.invoice.number}</td><td data-card-aside="">{l.amount.toFixed(2)}</td></tr>)}
        {!receipt.lines.length && <tr><td colSpan={several ? 4 : 3}>Kept as credit for the next fees</td></tr>}
      </tbody>
    </table></div>
    {receipt.unused > 0 && <div className="flex justify-between font-medium"><span>Kept as credit for the next fees</span><span>{formatRM(receipt.unused)}</span></div>}
    {receipt.reference && <p className="text-sm">Payment reference: {receipt.reference}</p>}
    <p className="ops-note">Thank you. Please keep this receipt for your records. Questions about your fees? Call us at {org.phone}.</p>
  </article>;
}
