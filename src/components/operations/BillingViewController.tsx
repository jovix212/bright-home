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

export async function BillingNavigation({ view, month, wide = true }: { view: "monthly" | "documents" | "payments"; month?: string; wide?: boolean }) {
  const user = await requireUser();
  const canMonthly = FEATURES.tuitionBilling && await hasPermission(user, "invoice.monthly.create");
  const canPayments = FEATURES.studentAccounts && user.role !== "TEACHER" && await hasPermission(user, "account.manage");
  const suffix = validMonth(month ?? "") ? `&month=${month}` : "";
  return <div className="ops-page pt-5" style={{ paddingBottom: 0, maxWidth: wide ? undefined : "var(--container-5xl)" }}><nav className="ops-tabs" aria-label="Billing views">
    {canMonthly && <Link className="ops-tab" aria-current={view === "monthly" ? "page" : undefined} href={`/invoices/monthly${suffix ? `?${suffix.slice(1)}` : ""}`}>Monthly billing</Link>}
    {FEATURES.invoicing && (user.role !== "TEACHER" || canMonthly) && <Link className="ops-tab" aria-current={view === "documents" ? "page" : undefined} href="/invoices">Documents</Link>}
    {canPayments && <Link className="ops-tab" aria-current={view === "payments" ? "page" : undefined} href={`/invoices/monthly?view=payments${suffix}`}>Payments</Link>}
  </nav></div>;
}

export async function BillingPaymentsView({ params }: { params: { q?: string; from?: string; to?: string; page?: string; month?: string } }) {
  requireFeature("studentAccounts");
  const user = await requirePermission("account.manage");
  if (user.role === "TEACHER") notFound();
  // Next may supply arrays for repeated query keys, regardless of this view's
  // narrow prop type. Invalid filters must not broaden the receipt query.
  const invalidType = [params.q, params.from, params.to, params.page, params.month].some(value => value !== undefined && typeof value !== "string");
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const from = typeof params.from === "string" ? params.from : "", to = typeof params.to === "string" ? params.to : "";
  const month = typeof params.month === "string" ? params.month : undefined;
  const invalid = invalidType || q.length > 160 || from && !isValidDateInput(from) || to && !isValidDateInput(to) || from && to && from > to;
  if (invalid) return <><BillingNavigation view="payments" month={month} /><PageHeader wide title="Payments" /><div className="ops-page"><p role="alert" className="ops-error">Check the search and received-date range.</p><Link className="ops-link" href="/invoices/monthly?view=payments">Clear filters</Link></div></>;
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
  function makeHref(nextPage: number) {
    const query = new URLSearchParams({ view: "payments", page: String(nextPage) });
    if (q) query.set("q", q); if (from) query.set("from", from); if (to) query.set("to", to);
    if (validMonth(params.month ?? "")) query.set("month", params.month!);
    return `/invoices/monthly?${query}`;
  }
  return <>
    <BillingNavigation view="payments" month={params.month} />
    <PageHeader wide title="Payments" subtitle={`${total} recorded payments. Filter by date received, separately from the billing month.`} />
    <div className="ops-page space-y-5">
      <form method="get" className="ops-card p-5 space-y-4"><input type="hidden" name="view" value="payments" />
        {validMonth(params.month ?? "") && <input type="hidden" name="month" value={params.month} />}
        <div className="ops-filter-grid"><label className="ops-label">Student or reference<input className="ops-field" name="q" maxLength={160} defaultValue={q} /></label>
          <label className="ops-label">Received from<DatePicker name="from" label="Received from" defaultValue={from} /></label><label className="ops-label">Received to<DatePicker name="to" label="Received to" defaultValue={to} /></label></div>
        <div className="flex flex-wrap gap-3"><button className="ops-button-secondary">Filter payments</button><Link className="ops-link text-sm" href="/invoices/monthly?view=payments">Clear filters</Link></div>
      </form>
      <section className="ops-card overflow-hidden"><div className="ops-scroll"><table className="ops-table"><thead><tr><th>Received</th><th>Student</th><th>Method / reference</th><th>Amount received</th><th>Receipt</th></tr></thead><tbody>
        {rows.map(row => <tr key={row.id}><td>{formatDateShort(row.receivedAt)}</td><td><Link className="ops-link" href={`/students/${row.student.id}?tab=account&activity=payments`}>{row.student.name}</Link></td><td>{row.method}{row.reference && <p className="text-xs text-muted">{row.reference}</p>}</td><td className="tabular-nums">{formatRM(row.amount)}</td><td><Link className="ops-link" href={`/payments/${row.id}`}>View receipt</Link></td></tr>)}
        {!rows.length && <tr><td colSpan={5} className="ops-empty">No recorded payments match these filters.</td></tr>}
      </tbody></table></div></section>
      <p className="ops-note">Applying existing credit creates no new payment. Earlier paid invoices without a payment receipt recorded here remain available in Documents.</p>
      <Pagination page={page} totalPages={pages} makeHref={makeHref} />
    </div>
  </>;
}
