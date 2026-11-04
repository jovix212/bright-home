import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { resolveParentToken, documentWindowStart } from "@/lib/parent-access";
import { invoiceBalance } from "@/lib/teacher-calculation";
import { formatBillingMonth, formatRM } from "@/lib/format";
import { appIdentity } from "@/lib/org";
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
  const { appName } = appIdentity(org);
  const outstanding = children.flatMap(c => c.invoices).reduce((s, i) => s + invoiceBalance(i).due, 0);
  return <main className="parent-shell">
    <header className="parent-header">
      {/* eslint-disable-next-line @next/next/no-img-element -- logos are stored as data URLs */}
      {org.logoUrl ? <img src={org.logoUrl} alt="" className="parent-logo" /> : <span className="parent-initials">{appName.slice(0, 2).toUpperCase()}</span>}
      <div><p className="parent-org">{org.name || appName}</p><h1>Documents for {parentName || "your family"}</h1></div>
    </header>
    <div className="parent-summary">
      <div><span>Children</span><strong>{children.length}</strong></div>
      <div><span>Documents · last 12 months</span><strong>{children.reduce((s, c) => s + c.invoices.length, 0)}</strong></div>
      <div><span>Amount still due</span><strong>{formatRM(Math.round(outstanding * 100) / 100)}</strong></div>
    </div>
    {children.map(c => <section key={c.id} className="parent-card">
      <h2>{c.name}{c.schoolLevel ? <span> · {c.schoolLevel}</span> : null}</h2>
      {c.invoices.length ? <ul>{c.invoices.map(inv => { const b = invoiceBalance(inv); const receipt = inv.status === "PAID" || b.due === 0; return <li key={inv.id}>
        <Link href={`/p/${token}/${inv.id}`}>
          <span className="parent-doc"><strong>{receipt ? "Receipt" : "Invoice"} #{inv.number}</strong><span>{inv.billingMonth ? `For ${formatBillingMonth(inv.billingMonth, inv.issueDate)}` : inv.issueDate.toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" })}</span></span>
          <span className="parent-amount"><strong>{formatRM(b.total)}</strong><span className={receipt ? "is-paid" : "is-due"}>{receipt ? "Paid" : b.paid > 0 ? `${formatRM(b.due)} due` : "Unpaid"}</span></span>
        </Link></li>; })}</ul> : <p className="parent-muted">No documents in the last 12 months.</p>}
    </section>)}
    <p className="parent-foot">Open a document and use “Save as PDF” or Print. This private link was shared by the centre; please do not forward it.</p>
  </main>;
}
