import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { requireStudentBillingAccess } from "@/lib/billing-access";
import { studentAccount } from "@/lib/student-accounts";
import { currentDate } from "@/lib/teacher-calculation";
import { formatDateShort } from "@/lib/format";
import { StudentPaymentEditor } from "./StudentPaymentEditor";

/** Server-owned, student-scoped context; no family targets or payroll data. */
export async function StudentPaymentContext({ studentId, highlightInvoiceId, autoOpen = false }: { studentId: string; highlightInvoiceId?: string; autoOpen?: boolean }) {
  requireFeature("studentAccounts");
  const user = await requirePermission("account.manage");
  if (user.role === "TEACHER") notFound();
  await requireStudentBillingAccess(studentId, user);
  const [student, account, teachers] = await Promise.all([
    prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: { name: true } }),
    studentAccount(studentId),
    prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (highlightInvoiceId && !account.invoices.some(i => i.id === highlightInvoiceId)) notFound();
  return <StudentPaymentEditor autoOpen={autoOpen} context={{ studentId, studentName: student.name, date: currentDate(), highlightInvoiceId,
    teachers, invoices: account.invoices.filter(i => i.status !== "DRAFT" && i.due > 0).map(i => ({ id: i.id, number: i.number, month: i.month, issueDate: i.issueDate.toISOString(), due: i.due })),
    credits: account.payments.filter(p => p.credit > 0).map(p => ({ id: p.id, label: `${formatDateShort(p.receivedAt)} · ${p.method}`, credit: p.credit })),
  }} />;
}
