import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { resolveParentToken, documentWindowStart } from "@/lib/parent-access";
import { invoiceBalance } from "@/lib/teacher-calculation";
import { formatBillingMonth, formatRM } from "@/lib/format";
import { appIdentity } from "@/lib/org";
import { familyRequestKey, receiptNo, paidByLabel } from "@/lib/payment-receipt";
import { Unavailable } from "./Unavailable";

export const metadata: Metadata = { title: "Family documents", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ParentDocuments({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveParentToken(token);
  if (!resolved) return <Unavailable />;
  const { access, org } = resolved;
  const children = await prisma.student.findMany({ where: { phoneKey: access.phoneKey }, orderBy: { birthYear: "asc" }, select: {
    id: true, name: true, schoolLevel: true,
    invoices: { where: { status: { not: "DRAFT" }, issueDate: { gte: documentWindowStart() } }, orderBy: { issueDate: "desc" }, include: { items: { select: { amount: true } }, allocations: { select: { amount: true } } } },
  } });
  const parentName = (await prisma.student.findFirst({ where: { phoneKey: access.phoneKey }, select: { parentName: true } }))?.parentName ?? "";
  const { appName, appInitials } = appIdentity(org);
  const outstanding = children.flatMap(c => c.invoices).reduce((s, i) => s + invoiceBalance(i).due, 0);
  // Payment receipts: a family payment at the counter is one receipt, though it is saved per child.
  const paymentRows = await prisma.studentPayment.findMany({ where: { student: { is: { phoneKey: access.phoneKey } }, receivedAt: { gte: documentWindowStart() } },
    orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }], select: { id: true, requestKey: true, studentId: true, receiptNumber: true, receivedAt: true, method: true, holder: true, amount: true, teacher: { select: { name: true } } } });
  const payments = [...paymentRows.reduce((groups, p) => {
    const key = familyRequestKey(p) ?? p.id;
    const group = groups.get(key);
    if (group) group.amount += p.amount; else groups.set(key, { ...p, amount: p.amount });
    return groups;
  }, new Map<string, (typeof paymentRows)[number]>()).values()];
  return <main className="parent-shell">
    <header className="parent-header">
      {/* eslint-disable-next-line @next/next/no-img-element -- logos are stored as data URLs */}
      {org.logoUrl ? <img src={org.logoUrl} alt="" className="parent-logo" /> : <span className="parent-initials">{appInitials}</span>}
      <div><p className="parent-org">{org.name || appName}</p><h1>Documents for {parentName || "your family"}</h1></div>
    </header>
    <div className="parent-summary">
      <div><span>Children</span><strong>{children.length}</strong></div>
      <div><span>Documents · last 12 months</span><strong>{children.reduce((s, c) => s + c.invoices.length, 0) + payments.length}</strong></div>
      <div><span>Amount still due</span><strong>{formatRM(Math.round(outstanding * 100) / 100)}</strong></div>
    </div>
    {children.map(c => <section key={c.id} className="parent-card">
      <h2>{c.name}{c.schoolLevel ? <span> · {c.schoolLevel}</span> : null}</h2>
      {c.invoices.length ? <ul>{c.invoices.map(inv => { const b = invoiceBalance(inv); const receipt = inv.status === "PAID" || b.due === 0; return <li key={inv.id}>
        <Link href={`/p/${token}/${inv.id}`}>
          <span className="parent-doc"><strong>{receipt ? "Receipt for invoice" : "Invoice"} #{inv.number}</strong><span>{inv.billingMonth ? `For ${formatBillingMonth(inv.billingMonth, inv.issueDate)}` : inv.issueDate.toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }).replace("Sept", "Sep")}</span></span>
          <span className="parent-amount"><strong>{formatRM(b.total)}</strong><span className={receipt ? "is-paid" : "is-due"}>{receipt ? "Paid" : b.paid > 0 ? `${formatRM(b.due)} due` : "Unpaid"}</span></span>
        </Link></li>; })}</ul> : <p className="parent-muted">No documents in the last 12 months.</p>}
    </section>)}
    {payments.length > 0 && <section className="parent-card">
      <h2>Payments received</h2>
      <ul>{payments.map(p => <li key={p.id}>
        <Link href={`/p/${token}/payment/${p.id}`}>
          <span className="parent-doc"><strong>Payment receipt {receiptNo(p)}</strong><span>{p.receivedAt.toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }).replace("Sept", "Sep")} · {paidByLabel(p)}</span></span>
          <span className="parent-amount"><strong>{formatRM(Math.round(p.amount * 100) / 100)}</strong><span className="is-paid">Received</span></span>
        </Link></li>)}</ul>
    </section>}
    <p className="parent-foot">Open a document and use “Save as PDF” or Print. This page is private to your family; please do not share its address.</p>
  </main>;
}
