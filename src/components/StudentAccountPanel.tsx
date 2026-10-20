import crypto from "node:crypto";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { studentAccount } from "@/lib/student-accounts";
import { formatRM, formatDateShort } from "@/lib/format";
import { currentDate } from "@/lib/teacher-calculation";
import { StudentPaymentForm } from "./operations/StudentPaymentForm";
export async function StudentAccountPanel({ studentId, canManage }: { studentId: string; canManage: boolean }) {
  const account = await studentAccount(studentId);
  const teachers = canManage ? await prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : [];
  return <section id="student-account" className="ops-card overflow-hidden"><h2 className="ops-card-title">Student account</h2><div className="p-5 space-y-5"><div className="grid grid-cols-2 gap-3"><div><p className="ops-metric-label">Unpaid issued invoices</p><p className="ops-metric-value">{formatRM(account.outstanding)}</p></div><div><p className="ops-metric-label">Credit for future invoices</p><p className="ops-metric-value text-[var(--brand-dark)]">{formatRM(account.credit)}</p></div></div>
    {canManage && <details><summary className="ops-link text-sm cursor-pointer">Record payment / apply credit</summary><div className="pt-4"><StudentPaymentForm key={crypto.randomUUID()} studentId={studentId} date={currentDate()} requestKey={crypto.randomUUID()} teachers={teachers} invoices={account.invoices.filter(i => i.status !== "DRAFT" && i.due > 0).map(i => ({ ...i, issueDate: i.issueDate.toISOString() }))} credits={account.payments.filter(p => p.credit > 0).map(p => ({ id: p.id, label: `${formatDateShort(p.receivedAt)} · ${p.method}`, credit: p.credit }))} /></div></details>}
    <details><summary className="text-sm cursor-pointer">Payment history · {account.payments.length} payments</summary><div className="ops-scroll pt-3"><table className="ops-table"><thead><tr><th>Received</th><th>Method</th><th>Amount</th><th>Unused credit</th><th>Receipt</th></tr></thead><tbody>{account.payments.map(p => <tr key={p.id}><td className="whitespace-nowrap">{formatDateShort(p.receivedAt)}</td><td>{p.method}</td><td className="whitespace-nowrap">{formatRM(p.amount)}</td><td className="whitespace-nowrap">{formatRM(p.credit)}</td><td>{canManage && <Link className="ops-link" href={`/payments/${p.id}`}>View</Link>}</td></tr>)}{!account.payments.length && <tr><td colSpan={5} className="ops-empty">No payments recorded in the account ledger. Previously paid invoices remain settled in invoice history.</td></tr>}</tbody></table></div></details>
    <p className="ops-note">Arrears stay on their original invoices. Credits carry forward without creating another tuition charge or another cash receipt.</p>
  </div></section>;
}
