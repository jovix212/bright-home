import { myDay } from "@/lib/malaysia-date";
import { prisma } from "@/lib/db";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { FEATURES } from "@/config/features";
import { studentBillingScope } from "@/lib/billing-access";
import { MonthlyBillingWorkspace, type BillingRow } from "./MonthlyBillingWorkspace";
import { notFound } from "next/navigation";
import { eligibleMonth, studentsForBillingMonth, validMonth } from "@/lib/tuition-calculation";
import { previewMonthlyBatch } from "@/lib/tuition-billing";
import { invoiceBalance, roundMoney } from "@/lib/teacher-calculation";
import { BillingPaymentsView } from "@/components/operations/BillingViewController";
import { telegramSetup, studentsLeftToInvoice } from "@/lib/announcements";
import { monthLabel } from "@/lib/telegram";
import { MonthAnnounce } from "./MonthAnnounce";

const shortWhen = (d: Date) => new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d).replace("Sept", "Sep");

/** Telegram line for this month, or nothing when Telegram is off, not set up, or not this user's job. */
async function announceLine(user: { id: string; role: string }, month: string) {
  if (!FEATURES.announcements || user.role === "TEACHER" || !(await hasPermission(user, "announcement.send"))) return null;
  const setup = await telegramSetup();
  if (!setup.ready) return null;
  const [post, left, issued] = await Promise.all([
    prisma.announcement.findUnique({ where: { billingMonth: month } }),
    studentsLeftToInvoice(month),
    prisma.invoice.count({ where: { billingMonth: month } }),
  ]);
  const state = post?.status === "SENT" ? { kind: "sent" as const, when: shortWhen(post.sentAt ?? post.createdAt) }
    : post?.status === "FAILED" ? { kind: "failed" as const, id: post.id, error: post.error ?? "" }
    : post ? { kind: "sending" as const, id: post.id }
    : { kind: "waiting" as const, left: left.ready, fixing: left.needsFixing, issued, auto: setup.autoMonthly };
  return <MonthAnnounce month={month} monthName={monthLabel(month)} state={state} />;
}

export default async function MonthlyInvoicesPage({ searchParams }: { searchParams: Promise<{ student?: string; month?: string; view?: string; q?: string; from?: string; to?: string; page?: string; find?: string; pay?: string; fix?: string }> }) {
  const params = await searchParams;
  if (params.view === "payments") return <BillingPaymentsView params={params} />;
  if (params.view) notFound();
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  const scope = await studentBillingScope(user);
  const today = myDay();
  const month = validMonth(params.month ?? "") ? params.month! : today.slice(0, 7);

  // Ready-made extra charges (Settings → Extra charges) for staff who may add extras to an invoice.
  const canMisc = await hasPermission(user, "invoice.misc.add");
  const presets = canMisc ? await prisma.lineItemPreset.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { description: "asc" }], select: { id: true, description: true, defaultPrice: true } }) : [];
  const students = await prisma.student.findMany({ where: { active: true, ...scope }, orderBy: { name: "asc" }, select: {
    id: true, name: true, studentCode: true, schoolLevel: true, parentName: true, parentPhone: true, phoneKey: true,
    invoices: { where: { billingMonth: { not: null } }, select: { billingMonth: true } },
    enrollments: { select: { subjectId: true, startMonth: true, endMonth: true, feePlan: { select: { level: true, subject: { select: { name: true } } } } } },
  } });
  if (params.student && !students.some(s => s.id === params.student)) notFound();
  const withMonths = students.map(({ invoices, ...student }) => ({ ...student, invoicedMonths: invoices.flatMap(invoice => invoice.billingMonth ? [invoice.billingMonth] : []) }));
  const monthStudents = studentsForBillingMonth(withMonths, month);
  const ids = monthStudents.map(s => s.id);

  const canAccounts = FEATURES.studentAccounts && user.role !== "TEACHER" && await hasPermission(user, "account.manage");
  const [previews, invoices, openInvoices, payments] = await Promise.all([
    previewMonthlyBatch(ids, month),
    prisma.invoice.findMany({ where: { studentId: { in: ids }, billingMonth: month }, select: { id: true, studentId: true, number: true, status: true } }),
    canAccounts ? prisma.invoice.findMany({ where: { studentId: { in: ids }, status: "SENT" }, select: { studentId: true, billingMonth: true, status: true, items: { select: { amount: true } }, allocations: { select: { amount: true } } } }) : [],
    canAccounts ? prisma.studentPayment.findMany({ where: { studentId: { in: ids } }, select: { studentId: true, amount: true, allocations: { select: { amount: true } } } }) : [],
  ]);

  // "Before" is every other unpaid invoice (earlier months and manual ones). This month's
  // issued invoice is kept apart so a not-yet-issued row adds its new total exactly once.
  const owing = new Map<string, number>(), dueThisMonth = new Map<string, number>(), credit = new Map<string, number>();
  for (const invoice of openInvoices) {
    const into = invoice.billingMonth === month ? dueThisMonth : owing;
    into.set(invoice.studentId, roundMoney((into.get(invoice.studentId) ?? 0) + invoiceBalance(invoice).due));
  }
  for (const payment of payments) credit.set(payment.studentId, roundMoney((credit.get(payment.studentId) ?? 0) + Math.max(0, payment.amount - payment.allocations.reduce((s, a) => s + a.amount, 0))));
  const previewById = new Map(previews.map(p => [p.studentId, p]));
  const invoiceById = new Map(invoices.map(i => [i.studentId, i]));

  const rows: BillingRow[] = monthStudents.map(s => {
    const preview = previewById.get(s.id);
    const invoice = invoiceById.get(s.id);
    const enrolled = s.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month));
    return {
      id: s.id, name: s.name, code: s.studentCode, level: s.schoolLevel || [...new Set(enrolled.map(e => e.feePlan.level))].join(", "),
      parentName: s.parentName, parentPhone: s.parentPhone, family: s.phoneKey || `student:${s.id}`,
      subjects: enrolled.map(e => e.feePlan.subject.name),
      state: invoice ? "invoiced" : !preview || preview.error ? "attention" : "ready",
      error: preview?.error ?? (preview ? undefined : "Unable to calculate this student's fees."),
      lines: (preview?.lines ?? []).map(l => ({ description: l.description, amount: l.amount })),
      total: preview?.total ?? 0, fingerprint: preview?.fingerprint ?? "",
      invoice: invoice ? { id: invoice.id, number: invoice.number, status: invoice.status } : undefined,
      owing: owing.get(s.id) ?? 0, dueThisMonth: dueThisMonth.get(s.id) ?? 0, credit: credit.get(s.id) ?? 0,
    };
  });

  const canManageSubjects = user.role !== "TEACHER" && await hasPermission(user, "student.subject.manage");
  const setupPlans = canManageSubjects ? await prisma.feePlan.findMany({ where: { active: true, subject: { active: true } }, select: { id: true, subjectId: true, level: true, mode: true, subject: { select: { name: true, code: true } }, rates: { select: { amount: true, effectiveMonth: true } } }, orderBy: { label: "asc" } }) : [];
  const setupStudents = canManageSubjects ? withMonths.filter(s => ids.includes(s.id)).map(s => ({ id: s.id, name: s.name, enrollments: s.enrollments })) : [];

  return <>
    {/* presets: the ready-made extra charges from Settings → Extra charges */}
    <MonthlyBillingWorkspace key={month} rows={rows} month={month} today={today} focusStudent={params.student ?? ""} initialTab={params.fix ? "attention" : "all"}
      unassigned={students.filter(s => !s.enrollments.length).length} showBalances={canAccounts} announce={await announceLine(user, month)}
      canMisc={canMisc} presets={presets.map(p => ({ id: p.id, description: p.description, price: p.defaultPrice }))} canManageSubjects={canManageSubjects} setupPlans={setupPlans} setupStudents={setupStudents} />
  </>;
}
