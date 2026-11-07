import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { FEATURES } from "@/config/features";
import { requireFeature } from "@/config/feature-guards";
import { requireUser, requirePermission, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { pageNumber, isValidDateInput } from "@/lib/date-range";
import { formatDateShort, formatRM } from "@/lib/format";
import { validMonth } from "@/lib/tuition-calculation";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { DatePicker } from "@/components/form/DatePicker";
import { studentBillingScope } from "@/lib/billing-access";

import { PhoneFilters } from "@/components/PhoneFilters";

export async function BillingNavigation({ view, month, wide = true }: { view: "monthly" | "documents" | "payments"; month?: string; wide?: boolean }) {
  const user = await requireUser();
  const canMonthly = FEATURES.tuitionBilling && await hasPermission(user, "invoice.monthly.create");
  const canPayments = FEATURES.studentAccounts && user.role !== "TEACHER" && await hasPermission(user, "account.manage");
  const suffix = validMonth(month ?? "") ? `&month=${month}` : "";
  return <div className="ops-page pt-5" style={{ paddingBottom: 0, maxWidth: wide ? undefined : "var(--container-5xl)" }}><nav className="ops-tabs" aria-label="Billing views">
    {canMonthly && <Link className="ops-tab" aria-current={view === "monthly" ? "page" : undefined} href={`/invoices/monthly${suffix ? `?${suffix.slice(1)}` : ""}`}>Monthly billing</Link>}
    {FEATURES.invoicing && (user.role !== "TEACHER" || canMonthly) && <Link className="ops-tab" aria-current={view === "documents" ? "page" : undefined} href="/invoices">Invoices &amp; receipts</Link>}
    {canPayments && <Link className="ops-tab" aria-current={view === "payments" ? "page" : undefined} href={`/invoices/monthly?view=payments${suffix}`}>Payments</Link>}
  </nav></div>;
}

export async function BillingPaymentsView({ params }: { params: { q?: string; from?: string; to?: string; page?: string; month?: string; find?: string; pay?: string } }) {
  requireFeature("studentAccounts");
  const user = await requirePermission("account.manage");
  if (user.role === "TEACHER") notFound();
  // Next may supply arrays for repeated query keys, regardless of this view's
  // narrow prop type. Invalid filters must not broaden the receipt query.
  const invalidType = [params.q, params.from, params.to, params.page, params.month, params.find, params.pay].some(value => value !== undefined && typeof value !== "string");
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const from = typeof params.from === "string" ? params.from : "", to = typeof params.to === "string" ? params.to : "";
  const invalid = invalidType || q.length > 160 || from && !isValidDateInput(from) || to && !isValidDateInput(to) || from && to && from > to;
  if (invalid) return <><PageHeader wide title="Payments" /><div className="ops-page"><p role="alert" className="ops-error">Check the search and received-date range.</p><Link className="ops-link" href="/invoices/monthly?view=payments">Clear filters</Link></div></>;
  const where: Prisma.StudentPaymentWhereInput = {
    ...(q ? { OR: [{ student: { name: { contains: q, mode: "insensitive" } } }, { reference: { contains: q, mode: "insensitive" } }] } : {}),
    ...((from || to) ? { receivedAt: {
      ...(from ? { gte: new Date(`${from}T00:00:00+08:00`) } : {}),
      ...(to ? { lte: new Date(`${to}T23:59:59.999+08:00`) } : {}),
    } } : {}),
  };
  const total = await prisma.studentPayment.count({ where });
  const pages = Math.max(1, Math.ceil(total / 25)), page = Math.min(pageNumber(params.page), pages);
  const rows = await prisma.studentPayment.findMany({ where, take: 25, skip: (page - 1) * 25,
    orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    select: { id: true, receivedAt: true, method: true, reference: true, amount: true, student: { select: { id: true, name: true } } },
  });
  // "Who paid?" lookup: scoped to the students this user may bill, never a family-wide search.
  const find = typeof params.find === "string" ? params.find.trim().slice(0, 80) : "";
  const scope = await studentBillingScope(user);
  const payStudent = typeof params.pay === "string" && params.pay
    ? await prisma.student.findFirst({ where: { id: params.pay, ...scope }, select: { id: true, name: true, studentCode: true, parentName: true } }) : null;

  function makeHref(nextPage: number) {
    const query = new URLSearchParams({ view: "payments", page: String(nextPage) });
    if (q) query.set("q", q); if (from) query.set("from", from); if (to) query.set("to", to);
    if (validMonth(params.month ?? "")) query.set("month", params.month!);
    return `/invoices/monthly?${query}`;
  }
  return <>
    <PageHeader wide title="Payments" subtitle="Record money received and find past receipts." />
    <div className="ops-page space-y-5">
      {/* Money is taken in one place: the Counter, where a family pays once for every child. */}
      <section className="ops-card p-5 space-y-3" aria-labelledby="record-payment-title">
        <div><h2 id="record-payment-title" className="text-base font-semibold">Take a payment</h2><p className="text-sm text-muted mt-1">Payments are taken at the Counter, where a family pays once for all their children and gets one receipt.</p></div>
        {payStudent ? <p className="text-sm"><Link className="ops-button-primary" href={`/counter?family=${encodeURIComponent(payStudent.id)}`}>Open {payStudent.name} at the Counter</Link></p>
        : <form method="get" action="/counter" className="flex flex-wrap items-end gap-3">
          <label className="ops-label flex-1 min-w-60" style={{ maxWidth: 520 }}>Student, parent, phone or student ID<input className="ops-field" name="q" maxLength={80} defaultValue={find} placeholder="Name, mobile or ID" /></label>
          <button className="ops-button-primary">Find at the Counter</button></form>}
      </section>
      <PhoneFilters active={[q, from, to].filter(Boolean).length}><form method="get" className="ops-card p-5 space-y-4"><input type="hidden" name="view" value="payments" />
        {validMonth(params.month ?? "") && <input type="hidden" name="month" value={params.month} />}
        <div className="ops-filter-grid"><label className="ops-label">Student or reference<input className="ops-field" name="q" maxLength={160} defaultValue={q} /></label>
          <label className="ops-label">Received from<DatePicker name="from" label="Received from" defaultValue={from} /></label><label className="ops-label">Received to<DatePicker name="to" label="Received to" defaultValue={to} /></label></div>
        <div className="flex flex-wrap gap-3"><button className="ops-button-secondary">Filter payments</button><Link className="ops-link text-sm" href="/invoices/monthly?view=payments">Clear filters</Link></div>
      </form></PhoneFilters>
      <section className="ops-card overflow-hidden"><h2 className="ops-card-title">Recorded payments <span className="text-sm font-normal text-muted">{total} in total</span></h2><div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Received</th><th>Student</th><th>Method / reference</th><th>Amount received</th><th>Receipt</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id}><td>{formatDateShort(row.receivedAt)}</td><td data-card-title=""><Link className="ops-link" href={`/students/${row.student.id}?tab=account&activity=payments`}>{row.student.name}</Link></td><td>{row.method}{row.reference && <p className="text-xs text-muted">{row.reference}</p>}</td><td className="tabular-nums" data-card-aside="">{formatRM(row.amount)}</td><td><Link className="ops-link" href={`/payments/${row.id}`}>View receipt</Link></td></tr>)}
        {!rows.length && <tr><td colSpan={5} className="ops-empty">No recorded payments match these filters.</td></tr>}
      </tbody></table></div></section>
      <p className="ops-note">Applying existing credit creates no new payment. Earlier paid invoices without a payment receipt recorded here remain available in Documents.</p>
      <Pagination page={page} totalPages={pages} makeHref={makeHref} />
    </div>
  </>;
}
