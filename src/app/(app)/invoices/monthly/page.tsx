import { prisma } from "@/lib/db";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { studentBillingScope } from "@/lib/billing-access";
import { PageHeader } from "@/components/PageHeader";
import { MonthlyInvoiceForm } from "./MonthlyInvoiceForm";
import { notFound } from "next/navigation";
import { validMonth } from "@/lib/tuition-calculation";

export default async function MonthlyInvoicesPage({ searchParams }: { searchParams: Promise<{ student?: string; month?: string }> }) {
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  const students = await prisma.student.findMany({ where: { active: true, ...await studentBillingScope(user) }, select: { id: true, name: true, parentName: true, parentPhone: true, invoices: { where: { billingMonth: { not: null } }, select: { billingMonth: true } }, enrollments: { select: { startMonth: true, endMonth: true, feePlan: { select: { level: true, subject: { select: { name: true } } } } } } }, orderBy: { name: "asc" } });
  const params = await searchParams;
  if (params.student && !students.some(s => s.id === params.student)) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const month = validMonth(params.month ?? "") ? params.month! : today.slice(0, 7);
  return <><PageHeader wide title="Monthly billing" subtitle="Review enrolled students for the month and issue their invoices together." />
    <div className="px-4 md:px-10 pb-10 max-w-7xl mx-auto"><MonthlyInvoiceForm key={`${params.student ?? ""}:${month}`} students={students.map(({ invoices, ...student }) => ({ ...student, invoicedMonths: invoices.flatMap(invoice => invoice.billingMonth ? [invoice.billingMonth] : []) }))} initialStudent={params.student ?? ""} initialMonth={month} today={today} canMisc={await hasPermission(user, "invoice.misc.add")} /></div>
  </>;
}
