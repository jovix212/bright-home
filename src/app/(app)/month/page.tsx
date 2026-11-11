import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { requireUser, hasPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { FEATURES } from "@/config/features";
import { PageHeader } from "@/components/PageHeader";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { studentsToSettle, teachersToSettle, monthName } from "@/lib/to-settle";
import { buildTuitionReport } from "@/lib/tuition-reports";
import { reconcileLedger } from "@/lib/accounting-check";
import { currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth } from "@/lib/tuition-calculation";
import { formatRM } from "@/lib/format";
import { MonthControls } from "../settings/accounts/MonthControls";

type StepState = "done" | "todo" | "later";
type Step = { key: string; title: string; state: StepState; figure: string; detail: string; action?: { href: string; text: string }; extra?: ReactNode };

/**
 * Month-end in one place: the five jobs in the order they are done, each with its live figure and one way in.
 * It only reads; every job is still done on its own page, under that page's own rules.
 */
export default async function MonthPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireUser();
  const owner = user.role === "OWNER";
  if (user.role === "TEACHER" || !FEATURES.tuitionBilling || !(owner || await hasPermission(user, "report.view"))) notFound();
  const sp = await searchParams;
  const thisMonth = currentMonth(), lastMonth = shiftMonth(thisMonth, -1);
  const books = FEATURES.accounting;
  // Open on the month that still needs finishing: last month until it is closed, then this month.
  const lastClosed = books ? Boolean(await prisma.accountingPeriod.findFirst({ where: { label: lastMonth, closed: true }, select: { id: true } })) : true;
  const month = validMonth(sp.month ?? "") ? sp.month! : lastClosed ? thisMonth : lastMonth;
  const ended = month < thisMonth, future = month > thisMonth, name = monthName(month);

  const [students, teachers, finance, closedRow, checks, canTeachers] = await Promise.all([
    studentsToSettle(user, month),
    FEATURES.teachers ? teachersToSettle(user, month, thisMonth) : null,
    FEATURES.reports ? buildTuitionReport({ kind: "finance", month }) : null,
    books ? prisma.accountingPeriod.findFirst({ where: { label: month, closed: true }, select: { id: true } }) : null,
    books && owner ? reconcileLedger(prisma) : null,
    hasPermission(user, "teacher.view"),
  ]);
  const s = students.cycle, t = teachers?.cycle, closed = Boolean(closedRow);
  const booksAgree = checks ? checks.every(c => c.ok) : true;
  const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

  const steps: Step[] = [];
  const billed = s.enrolled > 0 && !s.ready && !s.blocked;
  steps.push({ key: "bill", title: "Issue the invoices",
    state: billed ? "done" : "todo",
    figure: s.enrolled ? `${s.invoiced} of ${many(s.enrolled, "student")} invoiced · ${formatRM(s.billed)} in monthly invoices` : "No students have subjects this month",
    detail: billed ? `Every student with subjects has an invoice for ${name}.` : [s.ready && `${many(s.ready, "invoice")} ready to issue`, s.blocked && `${many(s.blocked, "student")} can’t be billed until fixed`].filter(Boolean).join(" · ") || "Add subjects to students, then issue.",
    action: students.can.monthly ? { href: `/invoices/monthly?month=${month}`, text: billed ? "Open billing" : "Issue invoices" } : undefined });

  const owed = s.owedThisMonth;
  steps.push({ key: "collect", title: "Collect the fees",
    state: s.billed > 0 && owed <= 0 ? "done" : s.billed > 0 ? "todo" : "later",
    figure: s.billed > 0 ? `${formatRM(s.collected)} collected of ${formatRM(s.billed)}` : "Nothing billed yet",
    detail: s.billed <= 0 ? "Starts once the invoices are issued." : owed > 0 ? `${formatRM(owed)} of ${name} fees is still unpaid. Unpaid fees carry over; they don’t stop the month from closing.` : `Every invoice for ${name} is paid.`,
    action: students.can.outstanding && owed > 0 ? { href: "/invoices/outstanding", text: "See who owes" } : undefined });

  if (t) {
    const approvedAll = t.teachers > 0 && t.approved === t.teachers, paidAll = t.teachers > 0 && t.paid === t.teachers;
    steps.push({ key: "approve", title: "Approve teacher pay",
      state: !ended ? "later" : approvedAll ? "done" : "todo",
      figure: t.teachers ? `${t.approved} of ${many(t.teachers, "statement")} approved` : "No teachers taught this month",
      detail: !ended ? `Pay is approved after ${name} ends.` : approvedAll ? `${formatRM(t.earned)} earned in ${name}.` : t.toApprove ? `${many(t.toApprove, "statement")} to check and approve · ${formatRM(t.toApproveSum)}` : "Some teachers have incomplete pay rules.",
      action: canTeachers && ended ? { href: approvedAll ? `/teachers?month=${month}` : `/teachers?month=${month}&pay=approve`, text: approvedAll ? "Open teachers & pay" : "Review and approve" } : undefined });
    steps.push({ key: "payout", title: "Pay the teachers",
      state: !ended || !t.approved ? "later" : paidAll ? "done" : "todo",
      figure: t.teachers ? `${formatRM(t.paidOut)} paid out of ${formatRM(t.earned)}` : "Nothing to pay",
      detail: !ended ? "Payouts are recorded after pay is approved." : paidAll ? "Every teacher’s payout is recorded." : t.approved - t.paid > 0 ? `${many(t.approved - t.paid, "approved statement")} waiting for payout.` : "Approve the statements first.",
      action: canTeachers && ended && t.approved - t.paid > 0 ? { href: `/teachers?month=${month}&pay=unpaid`, text: "Record payouts" } : undefined });
  }

  if (books) {
    const open = steps.filter(x => x.state === "todo" && x.key !== "collect");
    steps.push({ key: "close", title: "Close the month",
      state: closed ? "done" : ended ? "todo" : "later",
      figure: closed ? `${name} is closed` : ended ? `${name} is still open` : future ? `${name} hasn’t started` : `${name} is still running`,
      detail: closed ? "Its figures are frozen. Later corrections post in the next open month."
        : !ended ? "A month can be closed after it ends."
        : !owner ? "Only the owner can close a month."
        : !booksAgree ? "The books don’t agree with the records yet. Fix that in Settings → Accounts first."
        : open.length ? `Still open above: ${open.map(x => x.title.toLowerCase()).join(", ")}. Anything approved after closing posts in the next month.`
        : "Everything above is done. Closing freezes this month’s figures.",
      action: owner && !booksAgree ? { href: "/settings/accounts", text: "Open accounts settings" } : undefined,
      extra: owner && ended && booksAgree ? <MonthControls month={month} label={name} closed={closed} canClose /> : undefined });
  }

  const done = steps.filter(x => x.state === "done").length;
  const m = finance?.metrics ?? [];
  const extraBilled = Math.round(((m[0]?.value ?? s.billed) - s.billed) * 100) / 100;
  const money = (v: number | null | undefined) => v === null || v === undefined ? "—" : formatRM(v);

  return <>
    <PageHeader wide title="Month-end" subtitle={`${name} · ${done} of ${steps.length} steps done${closed ? " · closed" : ""}`} actions={<PeriodFilter month={month} />} />
    <div className="ops-page space-y-5">
      <section className="ops-card settle-list" aria-labelledby="month-steps-title">
        <div className="settle-list-head"><h2 id="month-steps-title">{name}, step by step</h2><small>In the order they’re done</small></div>
        {steps.map((step, i) => <div key={step.key} className="settle-group">
          <div className="settle-item" data-tone={step.state === "done" ? "brand" : step.state === "todo" ? "warning" : undefined}>
            <span className="settle-count" aria-hidden="true">{step.state === "done" ? "✓" : i + 1}</span>
            <div className="min-w-0">
              <b>{step.title} <span className="ops-pill ml-1 align-middle" data-tone={step.state === "done" ? "success" : step.state === "todo" ? "warning" : undefined}>{step.state === "done" ? "Done" : step.state === "todo" ? "To do" : "Not yet"}</span></b>
              <small className="tabular-nums">{step.figure}</small>
              <small>{step.detail}</small>
            </div>
            <div className="flex flex-col items-end gap-2 max-sm:col-start-2 max-sm:items-start">
              {step.action && <Link className={step.state === "todo" ? "ops-button-primary" : "ops-button-secondary"} href={step.action.href}>{step.action.text}</Link>}
              {step.extra}
            </div>
          </div>
        </div>)}
      </section>

      {finance && <section aria-labelledby="month-result-title" className="space-y-3">
        <h2 id="month-result-title" className="text-base font-semibold">{name} in plain numbers</h2>
        <div className="ops-metrics">
          <div className="ops-metric"><p className="ops-metric-label">Fees billed</p><p className="ops-metric-value">{money(m[0]?.value)}</p></div>
          <div className="ops-metric"><p className="ops-metric-label">Less teacher pay</p><p className="ops-metric-value">{money(m[1]?.value)}</p></div>
          <div className="ops-metric"><p className="ops-metric-label">Less other expenses</p><p className="ops-metric-value">{money(m[2]?.value)}</p></div>
          <div className="ops-metric"><p className="ops-metric-label">{(m[3]?.value ?? 0) < 0 ? "Loss" : "Profit"}</p><p className="ops-metric-value">{m[3]?.value === null || m[3]?.value === undefined ? "—" : formatRM(Math.abs(m[3].value))}</p></div>
        </div>
        <p className="ops-note">{m[3]?.value === null ? "Profit can’t be worked out until every teacher has pay rules for this month. " : !ended ? "The month is still running, so these figures will change. " : ""}
          Fees are what was billed for {name}, paid or not.{extraBilled > 0 ? ` That includes ${formatRM(extraBilled)} invoiced outside the monthly run.` : ""}{" "}<Link className="ops-link" href={`/reports?kind=finance&month=${month}`}>Open the full profit &amp; loss</Link></p>
      </section>}
    </div>
  </>;
}
