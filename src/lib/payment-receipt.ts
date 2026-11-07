import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { roundMoney } from "./teacher-calculation";

import { receiptNo } from "./receipt-number";
export { receiptNo };

/** A counter payment for several children is saved as one payment per child, keyed `<request>:<studentId>`. */
export function familyRequestKey(payment: { requestKey: string; studentId: string }) {
  const suffix = `:${payment.studentId}`;
  return payment.requestKey.endsWith(suffix) ? payment.requestKey.slice(0, -suffix.length) : null;
}

/** "Cash · taken in class by Mr Wong" */
export function paidByLabel(payment: { method: string; holder: string; teacher: { name: string } | null }) {
  return payment.holder === "TEACHER" && payment.teacher ? `${payment.method} · taken in class by ${payment.teacher.name}` : payment.method;
}

/**
 * One receipt for one payment, or for a whole family payment taken at the counter.
 * `scope` limits which students' payments may be shown (the parent link passes its family).
 */
export async function loadPaymentReceipt(id: string, scope: Prisma.StudentWhereInput = {}) {
  const first = await prisma.studentPayment.findFirst({ where: { id, student: { is: scope } }, select: { id: true, requestKey: true, studentId: true } });
  if (!first) return null;
  const family = familyRequestKey(first);
  const payments = await prisma.studentPayment.findMany({
    where: family ? { requestKey: { startsWith: `${family}:` }, student: { is: scope } } : { id: first.id },
    include: { student: true, teacher: { select: { name: true } }, allocations: { include: { invoice: true }, orderBy: { createdAt: "asc" } } },
    orderBy: [{ student: { birthYear: "asc" } }, { id: "asc" }],
  });
  const lead = payments[0];
  const lines = payments.flatMap(p => p.allocations.map(a => ({ id: a.id, studentName: p.student.name, invoice: a.invoice, amount: a.amount })));
  const unused = roundMoney(payments.reduce((s, p) => s + p.amount - p.allocations.reduce((t, a) => t + a.amount, 0), 0));
  return {
    id: lead.id,
    number: receiptNo(lead),
    receivedAt: lead.receivedAt,
    paidBy: paidByLabel(lead),
    reference: lead.reference,
    parentName: lead.student.parentName,
    parentPhone: lead.student.parentPhone,
    students: payments.map(p => ({ id: p.student.id, name: p.student.name, schoolLevel: p.student.schoolLevel })),
    total: roundMoney(payments.reduce((s, p) => s + p.amount, 0)),
    lines,
    unused,
    family: payments.length > 1,
  };
}

export type PaymentReceipt = NonNullable<Awaited<ReturnType<typeof loadPaymentReceipt>>>;
