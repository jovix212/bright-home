import Link from "next/link";
import { studentAccount } from "@/lib/student-accounts";
import { formatRM, formatDateShort } from "@/lib/format";
import { StudentPaymentContext } from "./operations/StudentPaymentContext";
import { roundMoney } from "@/lib/teacher-calculation";
import type { ReactNode } from "react";

export async function StudentAccountPanel({ studentId, canManage, invoiceHistory, activity = "invoices", navigation, summary = true }: {
  studentId: string; canManage: boolean; invoiceHistory?: ReactNode; summary?: boolean;
  activity?: "invoices" | "payments"; navigation?: ReactNode;
}) {
  const account = await studentAccount(studentId);
  const issued = account.invoices.filter(invoice => invoice.status !== "DRAFT");
  return <section id="student-account" className="min-w-0 space-y-5" aria-labelledby="student-account-title">
    <h2 id="student-account-title" className="sr-only">Student account</h2>
    {summary && <div className="ops-card overflow-hidden">
      <div className="ops-account-summary">
        <div><p className="ops-metric-label">Outstanding on issued invoices</p><p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{formatRM(account.outstanding)}</p><p className="ops-note mt-1">All issued periods · drafts excluded</p></div>
        <dl className="ops-account-facts">
          <div><dt className="ops-metric-label">Issued charges</dt><dd>{formatRM(roundMoney(issued.reduce((sum, invoice) => sum + invoice.total, 0)))}</dd></div>
          <div><dt className="ops-metric-label">Applied / settled</dt><dd>{formatRM(roundMoney(issued.reduce((sum, invoice) => sum + invoice.paid, 0)))}</dd></div>
          <div><dt className="ops-metric-label">Available credit</dt><dd className="text-brand-dark">{formatRM(account.credit)}</dd></div>
        </dl>
      </div>
      <p className="ops-note border-t border-border px-6 py-3">Issued charges exclude drafts. Applied / settled includes previously paid invoices without account-ledger receipts; it is not a cash collections total.</p>
    </div>}
    <div className="ops-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border p-5">
        <div><h3 className="font-semibold">Invoices and payments</h3>{summary && <p className="ops-note mt-1">Original invoices and payment records stay linked to this student.</p>}</div>
        {canManage && summary && <StudentPaymentContext studentId={studentId} />}
      </div>
      <div className="p-5 space-y-4">
        {navigation}
        {activity === "invoices" ? invoiceHistory : <div>
          <h3 className="text-sm font-semibold">Payment history · {account.payments.length} {account.payments.length === 1 ? "payment" : "payments"}</h3>
          <div className="ops-scroll pt-3"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Received</th><th>Method</th><th>Amount</th><th>Unused credit</th><th>Receipt</th></tr></thead><tbody>
            {account.payments.map(payment => <tr key={payment.id}>
              <td className="whitespace-nowrap">{formatDateShort(payment.receivedAt)}</td><td>{payment.method}</td>
              <td className="tabular-nums whitespace-nowrap" data-card-aside="">{formatRM(payment.amount)}</td><td className="tabular-nums whitespace-nowrap">{formatRM(payment.credit)}</td>
              <td>{canManage && <Link className="ops-link" href={`/payments/${payment.id}`}>View receipt</Link>}</td>
            </tr>)}
            {!account.payments.length && <tr><td colSpan={5} className="ops-empty">No payments recorded in the account ledger. Previously paid invoices remain settled in invoice history.</td></tr>}
          </tbody></table></div>
        </div>}
      </div>
      <p className="ops-note border-t border-border px-5 py-3">Unpaid amounts stay on their own month’s invoice. If a parent pays extra, it is kept as credit and used on the next invoice automatically.</p>
    </div>
  </section>;
}
