import { prisma } from "@/lib/db";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { studentBillingScope } from "@/lib/billing-access";
import { PageHeader } from "@/components/PageHeader";
import { MonthlyInvoiceForm } from "./MonthlyInvoiceForm";
import { notFound } from "next/navigation";

export default async function MonthlyInvoicesPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  const students = await prisma.student.findMany({ where: { active: true, ...await studentBillingScope(user) }, select: { id: true, name: true, enrollments: { select: { startMonth: true, endMonth: true, feePlan: { select: { level: true, subject: { select: { name: true } } } } } } }, orderBy: { name: "asc" } });
  const params = await searchParams;
  if (params.student && !students.some(s => s.id === params.student)) notFound();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <><PageHeader wide title="Monthly billing" subtitle="Review enrolled students for the month and issue their invoices together." />
    <div className="px-4 md:px-10 pb-10 max-w-7xl mx-auto"><MonthlyInvoiceForm students={students} initialStudent={params.student ?? ""} today={today} canMisc={await hasPermission(user, "invoice.misc.add")} /></div>
  </>;
}
