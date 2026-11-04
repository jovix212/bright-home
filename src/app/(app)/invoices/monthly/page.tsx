import { prisma } from "@/lib/db";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { studentBillingScope } from "@/lib/billing-access";
import { PageHeader } from "@/components/PageHeader";
import { MonthlyInvoiceForm } from "./MonthlyInvoiceForm";
import { notFound } from "next/navigation";
import { validMonth } from "@/lib/tuition-calculation";
import { BillingNavigation, BillingPaymentsView } from "@/components/operations/BillingViewController";

export default async function MonthlyInvoicesPage({ searchParams }: { searchParams: Promise<{ student?: string; month?: string; view?: string; q?: string; from?: string; to?: string; page?: string }> }) {
  const params = await searchParams;
  if (params.view === "payments") return <BillingPaymentsView params={params} />;
  if (params.view) notFound();
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  const students = await prisma.student.findMany({ where: { active: true, ...await studentBillingScope(user) }, select: { id: true, name: true, parentName: true, parentPhone: true, invoices: { where: { billingMonth: { not: null } }, select: { billingMonth: true } }, enrollments: { select: { subjectId: true, startMonth: true, endMonth: true, feePlan: { select: { level: true, subject: { select: { name: true } } } } } } }, orderBy: { name: "asc" } });
  const canManageSubjects = user.role !== "TEACHER" && await hasPermission(user, "student.subject.manage");
  const setupPlans = canManageSubjects ? await prisma.feePlan.findMany({ where: { active: true, subject: { active: true } }, select: { id: true, subjectId: true, level: true, mode: true, subject: { select: { name: true } }, rates: { select: { amount: true, effectiveMonth: true } } }, orderBy: { label: "asc" } }) : [];
  if (params.student && !students.some(s => s.id === params.student)) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const month = validMonth(params.month ?? "") ? params.month! : today.slice(0, 7);
  return <><BillingNavigation view="monthly" month={month} /><PageHeader wide title="Monthly billing" subtitle="Review enrolled students for the month and issue their invoices together." />
    <div className="ops-page"><MonthlyInvoiceForm key={params.student ?? ""} students={students.map(({ invoices, ...student }) => ({ ...student, invoicedMonths: invoices.flatMap(invoice => invoice.billingMonth ? [invoice.billingMonth] : []) }))} initialStudent={params.student ?? ""} initialMonth={month} today={today} canMisc={await hasPermission(user, "invoice.misc.add")} canManageSubjects={canManageSubjects} setupPlans={setupPlans} /></div>
  </>;
}
