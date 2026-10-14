import { prisma } from "@/lib/db";
import { requirePermission, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { studentBillingScope } from "@/lib/billing-access";
import { PageHeader } from "@/components/PageHeader";
import { MonthlyInvoiceForm } from "./MonthlyInvoiceForm";

export default async function MonthlyInvoicesPage({ searchParams }: { searchParams: Promise<{ student?: string }> }) {
  requireFeature("tuitionBilling");
  const user = await requirePermission("invoice.monthly.create");
  const students = await prisma.student.findMany({ where: { active: true, ...await studentBillingScope(user) }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const params = await searchParams;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <><PageHeader title="Monthly invoices" subtitle="Load each student's enrolled subjects, add optional extras and issue one invoice per student." />
    <div className="px-4 md:px-10 pb-12 max-w-5xl"><MonthlyInvoiceForm students={students} initialStudent={params.student ?? ""} today={today} canMisc={await hasPermission(user, "invoice.misc.add")} /></div>
  </>;
}
