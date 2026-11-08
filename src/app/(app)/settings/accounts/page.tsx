import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SettingsNavigation } from "@/components/SettingsNavigation";
import { reconcileLedger } from "@/lib/accounting-check";
import { accountingMonths } from "@/lib/accounting-periods";
import { formatMonthShort, formatRM } from "@/lib/format";
import { MonthControls, RebuildBooks } from "./MonthControls";

// Each rebuild step works for about 45 s; this leaves room for the checks around it.
export const maxDuration = 300;

export default async function AccountsSettingsPage() {
  await requireAdmin();
  const [checks, months] = await Promise.all([reconcileLedger(prisma), accountingMonths(prisma)]);
  const failed = checks.filter(c => !c.ok);
  return <>
    <PageHeader wide title="Accounts" subtitle="Close each month once the accountant has checked it. A closed month's figures never change; later corrections appear in the month they are made." />
    <SettingsNavigation />
    <div className="ops-page space-y-5">
      <div className="ops-banner" data-tone={failed.length ? "danger" : undefined}>
        <span className="ops-pill" data-tone={failed.length ? "danger" : "success"}>{failed.length ? "Needs attention" : "Books agree"}</span>
        <span className="text-sm">{failed.length
          ? "The books don't agree with the records, so months can't be closed. Rebuild them from the records below."
          : `All ${checks.length} checks match the records: fees owed, credit, cash, teacher pay and expenses.`}</span>
        <Link className="ops-link text-sm ml-auto" href="/reports/accounts">Open the accounts</Link>
      </div>
      {failed.length > 0 && <RebuildBooks />}
      {failed.length > 0 && <section className="ops-card overflow-hidden">
        <h2 className="ops-card-title">Checks that don&apos;t match</h2>
        <div className="ops-scroll"><table className="ops-table">
          <thead><tr><th>Check</th><th className="text-right">Ledger</th><th className="text-right">Records</th></tr></thead>
          <tbody>{failed.map(c => <tr key={c.name}><td>{c.name}</td><td className="text-right tabular-nums">{formatRM(c.ledger)}</td><td className="text-right tabular-nums">{formatRM(c.records)}</td></tr>)}</tbody>
        </table></div>
      </section>}
      <section className="ops-card overflow-hidden">
        <h2 className="ops-card-title">Months<span className="ops-note">Months that have ended</span></h2>
        {months.length === 0 ? <p className="ops-empty text-sm">No past months with entries yet.</p> : <div className="ops-scroll"><table className="ops-table ops-table-stack">
          <thead><tr><th>Month</th><th>Entries</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead>
          <tbody>{months.map(m => <tr key={m.month}>
            <td className="font-medium">{formatMonthShort(m.month)}</td>
            <td className="tabular-nums">{m.entries.toLocaleString("en-MY")}</td>
            <td><span className="ops-pill" data-tone={m.closed ? "success" : undefined}>{m.closed ? "Closed" : "Open"}</span></td>
            <td className="text-right"><MonthControls month={m.month} label={formatMonthShort(m.month)} closed={m.closed} canClose={!failed.length} /></td>
          </tr>)}</tbody>
        </table></div>}
      </section>
      <details className="ops-card p-5"><summary className="cursor-pointer text-base font-semibold">What closing a month does</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm">
          <li>The month&apos;s profit and loss and its balance sheet stay exactly as they were when you closed it.</li>
          <li>Staff can still correct records from that month. The difference is posted on the day of the correction, marked &ldquo;Correction to a closed month&rdquo;.</li>
          <li>Something that belongs to a closed month, such as approving its teacher pay late, is posted on the first day of the next open month.</li>
          <li>You can reopen a month with a reason. It is recorded in the activity log.</li>
        </ul>
      </details>
    </div>
  </>;
}
