import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { getOrgSettings } from "@/lib/org";
import { formatBillingMonth, formatRM, formatDateShort } from "@/lib/format";
import { roundMoney } from "@/lib/teacher-calculation";
import { PrintButton } from "@/components/operations/PrintButton";
export default async function PaymentReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  requireFeature("studentAccounts"); const user = await requirePermission("account.manage"); if (user.role === "TEACHER") notFound();
  const { id } = await params;
  const [payment, org] = await Promise.all([prisma.studentPayment.findUnique({ where: { id }, include: { student: true, allocations: { include: { invoice: true }, orderBy: { createdAt: "asc" } } } }), getOrgSettings()]);
  if (!payment) notFound();
  const unused = roundMoney(payment.amount - payment.allocations.reduce((s, a) => s + a.amount, 0));
  return <div className="ops-page pt-8"><div className="flex flex-wrap gap-3 mb-5 bh-no-print"><Link className="ops-button-secondary" href={`/students/${payment.studentId}#student-account`}>Student account</Link><PrintButton /></div><article className="bh-print-area ops-report ops-card p-6 sm:p-10 space-y-6 max-w-3xl mx-auto"><header><p className="text-lg font-semibold">{org.name}</p><p className="ops-note whitespace-pre-line">{org.address}</p><p className="ops-note">{org.phone} · {org.email}</p></header><div className="flex flex-wrap justify-between gap-4 border-y border-border py-5"><div><h1 className="text-2xl font-semibold">Payment receipt</h1><p className="ops-note mt-2 break-all">Reference: {payment.id}</p></div><div className="text-sm"><p>{formatDateShort(payment.receivedAt)}</p><p className="mt-1">{payment.method}</p></div></div><div className="text-sm space-y-1"><p className="font-semibold">{payment.student.name}</p><p>{payment.student.parentName}</p><p>{payment.student.parentPhone}</p></div><div><p className="ops-metric-label">Amount received</p><p className="text-3xl font-semibold mt-2">{formatRM(payment.amount)}</p></div><div className="ops-scroll"><table className="ops-table"><thead><tr><th>Applied to</th><th>Lessons for</th><th>Amount (RM)</th></tr></thead><tbody>{payment.allocations.map(a => <tr key={a.id}><td>Invoice #{a.invoice.number}</td><td>{a.invoice.billingMonth ? formatBillingMonth(a.invoice.billingMonth, a.invoice.issueDate) : "Manual invoice"}</td><td>{a.amount.toFixed(2)}</td></tr>)}{!payment.allocations.length && <tr><td colSpan={3}>Held as student credit</td></tr>}</tbody></table></div><div className="flex justify-between font-medium"><span>Unused credit carried forward</span><span>{formatRM(unused)}</span></div>{payment.reference && <p className="text-sm">Payment reference: {payment.reference}</p>}<p className="ops-note">This receipt is for one payment. How it was split across invoices, and any credit left, are shown as they were when this copy was printed. Using existing credit doesn’t create another payment.</p></article></div>;
}
