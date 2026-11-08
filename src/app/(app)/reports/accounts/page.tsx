import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { FEATURES } from "@/config/features";
import { prisma } from "@/lib/db";
import { formatRM, formatDateShort } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { DatePicker } from "@/components/form/DatePicker";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { ReportTable } from "@/components/operations/ReportTable";
import { ReportNavigation } from "@/components/operations/ReportNavigation";
import { ReportExportMenu } from "@/components/operations/ReportExportMenu";
import { reportSectionLinks } from "@/lib/report-navigation";
import { ACCOUNT_VIEWS, accountsPresets, buildAccountsReport, parseAccountsQuery, todayMY, type AccountsQuery } from "@/lib/accounting-reports";

const href = (q: AccountsQuery, change: Partial<AccountsQuery> = {}) => `/reports/accounts?${new URLSearchParams({ ...q, ...change })}`;

export default async function AccountsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  requireFeature("reports"); requireFeature("accounting");
  const user = await requirePermission("accounts.view");
  if (user.role === "TEACHER") notFound();
  const sp = await searchParams;
  const params = new URLSearchParams(Object.entries(sp).filter((v): v is [string, string] => v[1] !== undefined));
  const [canExport, canReports, accounts] = await Promise.all([
    hasPermission(user, "data.export"), hasPermission(user, "report.view"),
    prisma.account.findMany({ where: { active: true }, select: { code: true, name: true }, orderBy: { code: "asc" } }),
  ]);
  const today = todayMY();
  let q: AccountsQuery;
  try { q = parseAccountsQuery(params, today); }
  catch (error) {
    return <><PageHeader wide title="Accounts" /><div className="ops-page space-y-3"><p className="ops-error">{error instanceof Error ? error.message : "Invalid report"}</p><Link className="ops-link" href="/reports/accounts">Reset</Link></div></>;
  }
  let report;
  try { report = await buildAccountsReport(prisma, q, formatDateShort); }
  catch (error) {
    return <><PageHeader wide title="Accounts" /><div className="ops-page space-y-3"><p className="ops-error">{error instanceof Error ? error.message : "Could not read the accounts."}</p><Link className="ops-link" href="/reports/accounts">Reset</Link></div></>;
  }
  const query = new URLSearchParams(q).toString();
  const asAt = q.view === "bs";
  const asAtPresets = [{ label: "Today", to: today }, ...accountsPresets(today).filter(p => p.id === "last-month" || p.id === "last-year").map(p => ({ label: p.id === "last-month" ? "End of last month" : "End of last year", to: p.to }))];

  return <>
    <PageHeader wide title="Reports" subtitle="The centre's books, posted automatically from every invoice, payment, teacher payout and expense"
      actions={canExport ? <ReportExportMenu query={query} endpoint="/api/reports/accounts/export" printPage={null} /> : undefined} />
    <div className="ops-page space-y-5">
      {canReports && <ReportNavigation items={reportSectionLinks({ section: "accounts", month: today.slice(0, 7) }, FEATURES.teachers, true)} active="accounts" currentHref={`/reports/accounts?${query}`} />}
      <nav className="report-segments" aria-label="Accounts report">
        {ACCOUNT_VIEWS.map(v => <Link key={v.id} href={href(q, { view: v.id })} aria-current={q.view === v.id ? "true" : undefined}>{v.label}</Link>)}
      </nav>
      <div className="flex flex-wrap items-end gap-4">
        <AutoSubmitForm className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="view" value={q.view} />
          {q.view !== "ledger" && <input type="hidden" name="account" value={q.account} />}
          {q.view === "ledger" && <label className="ops-label min-w-56">Account<select className="ops-field" name="account" defaultValue={q.account}>{accounts.map(a => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>}
          {asAt ? <input type="hidden" name="from" value={q.from} /> : <label className="ops-label">From<DatePicker label="From" name="from" defaultValue={q.from} required /></label>}
          <label className="ops-label">{asAt ? "As at" : "To"}<DatePicker label={asAt ? "As at" : "To"} name="to" defaultValue={q.to} required /></label>
        </AutoSubmitForm>
        <nav className="report-segments" aria-label="Quick period">
          {asAt
            ? asAtPresets.map(p => <Link key={p.label} href={href(q, { to: p.to })} aria-current={q.to === p.to ? "true" : undefined}>{p.label}</Link>)
            : accountsPresets(today).map(p => <Link key={p.id} href={href(q, { from: p.from, to: p.to })} aria-current={q.from === p.from && q.to === p.to ? "true" : undefined}>{p.label}</Link>)}
        </nav>
      </div>
      <div><h2 className="font-semibold">{report.title}</h2><p className="ops-note">{report.subtitle}</p></div>
      <div className="ops-metrics">{report.metrics.map(m => <div className="ops-metric" key={m.label}>
        <p className="ops-metric-label">{m.label}</p>
        <p className={`ops-metric-value${m.tone === "warning" ? " text-warning" : ""}`}>{formatRM(m.value)}</p>
      </div>)}</div>
      {report.sections.map(section => <ReportTable key={`${query}:${section.title}`} section={section} />)}
      <details className="ops-card p-5"><summary className="text-sm cursor-pointer font-medium">How these figures are worked out</summary>
        <div className="space-y-2 pt-4">{report.notes.map(n => <p className="ops-note" key={n}>{n}</p>)}</div>
      </details>
    </div>
  </>;
}
