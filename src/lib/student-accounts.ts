import { prisma } from "./db";
import crypto from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { invoiceBalance, money, roundMoney, suggestOldest } from "./teacher-calculation";
import { serializable, assertFinanceAccess } from "./teacher-service";
import { isValidDateInput } from "./date-range";
import { writeAudit, auditMoney } from "./audit-log";

export type AllocationInput = { invoiceId: string; amount: number };
async function allocate(tx: Prisma.TransactionClient, paymentId: string, studentId: string, entries: AllocationInput[], actorId: string, requestKey?: string) {
  if (new Set(entries.map(e => e.invoiceId)).size !== entries.length) throw new Error("An invoice is listed twice.");
  const payment = await tx.studentPayment.findUniqueOrThrow({ where: { id: paymentId }, include: { allocations: true } });
  const available = roundMoney(payment.amount - payment.allocations.reduce((s, a) => s + a.amount, 0));
  const total = roundMoney(entries.reduce((s, a) => s + money(a.amount), 0));
  if (total > available) throw new Error("Allocations exceed this payment's unused credit.");
  const applied: string[] = [];
  for (const [index, entry] of entries.entries()) {
    if (entry.amount === 0) continue;
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: entry.invoiceId }, include: { items: true, allocations: true } });
    if (invoice.studentId !== studentId || invoice.status === "DRAFT") throw new Error("Choose an issued invoice for this student.");
    const balance = invoiceBalance(invoice);
    if (entry.amount > balance.due) throw new Error(`Allocation exceeds the outstanding amount on invoice #${invoice.number}. Reload the balances.`);
    await tx.paymentAllocation.create({ data: { id: requestKey ? `credit:${requestKey}:${index}` : undefined, paymentId, invoiceId: invoice.id, amount: money(entry.amount), createdById: actorId } });
    const paid = roundMoney(balance.due - entry.amount) === 0;
    await tx.invoice.update({ where: { id: invoice.id }, data: { status: paid ? "PAID" : "SENT", paidAt: paid ? new Date() : null, paymentMethod: paid ? payment.method : null } });
    applied.push(`${auditMoney(entry.amount)} to #${invoice.number}${paid ? " (now paid)" : ""}`);
  }
  return applied;
}
export async function recordPayment(input: { requestKey: string; studentId: string; amount: number; receivedAt: string; method: string; reference: string; holder: string; teacherId: string | null; allocations: AllocationInput[]; actorId: string }) {
  money(input.amount);
  if (!input.requestKey || input.amount <= 0 || !isValidDateInput(input.receivedAt) || input.receivedAt > new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()) || !input.method.trim() || !["CENTRE", "TEACHER"].includes(input.holder)) throw new Error("Check the payment amount, date, method and destination.");
  if (input.holder === "TEACHER" && !input.teacherId) throw new Error("Choose the teacher who still holds these funds.");
  return serializable(async tx => {
    await assertFinanceAccess(tx, input.actorId, "account.manage");
    const previous = await tx.studentPayment.findUnique({ where: { requestKey: input.requestKey } });
    if (previous) {
      if (previous.studentId !== input.studentId || previous.amount !== input.amount || previous.holder !== input.holder || previous.teacherId !== input.teacherId || previous.method !== input.method.trim()) throw new Error("This submission was already saved with different details. Reload the account before recording another payment.");
      return previous;
    }
    if (input.teacherId && !(await tx.teacher.findUnique({ where: { id: input.teacherId } }))) throw new Error("Teacher no longer exists.");
    const payment = await tx.studentPayment.create({ data: { requestKey: input.requestKey, studentId: input.studentId, amount: input.amount, receivedAt: new Date(`${input.receivedAt}T00:00:00+08:00`), method: input.method.trim(), reference: input.reference.trim() || null, holder: input.holder, teacherId: input.teacherId, createdById: input.actorId } });
    const applied = await allocate(tx, payment.id, input.studentId, input.allocations, input.actorId);
    await writeAudit(tx, { entity: "Payment", entityId: payment.id, studentId: input.studentId, action: "CREATE", actor: { id: input.actorId },
      summary: `Recorded ${payment.method} payment of ${auditMoney(payment.amount)} received ${input.receivedAt}${payment.holder === "TEACHER" ? " (held by teacher)" : ""}${applied.length ? `; applied ${applied.join(", ")}` : "; kept as credit"}`,
      reason: payment.reference });
    return payment;
  });
}
export async function applyCredit(paymentId: string, allocations: AllocationInput[], actorId: string, requestKey: string = crypto.randomUUID()) {
  if (!requestKey || requestKey.length > 120) throw new Error("Reload the credit form before saving.");
  return serializable(async tx => {
    await assertFinanceAccess(tx, actorId, "account.manage");
    const payment = await tx.studentPayment.findUniqueOrThrow({ where: { id: paymentId } });
    const entries = allocations.filter(a => a.amount !== 0).sort((a, b) => a.invoiceId.localeCompare(b.invoiceId));
    if (!entries.length) throw new Error("Choose an invoice allocation.");
    const previous = await tx.paymentAllocation.findMany({ where: { id: { startsWith: `credit:${requestKey}:` } } });
    if (previous.length) {
      if (previous.length !== entries.length || entries.some((e, i) => { const a = previous.find(a => a.id === `credit:${requestKey}:${i}`); return !a || a.paymentId !== paymentId || a.invoiceId !== e.invoiceId || a.amount !== e.amount; })) throw new Error("This credit submission was already saved with different details. Reload the account.");
      return payment.studentId;
    }
    const applied = await allocate(tx, payment.id, payment.studentId, entries, actorId, requestKey);
    await writeAudit(tx, { entity: "Payment", entityId: payment.id, studentId: payment.studentId, action: "CREDIT", actor: { id: actorId }, summary: `Applied existing credit: ${applied.join(", ")}` });
    return payment.studentId;
  });
}

/** Called only inside the invoice-issuing transaction, after its permission
 * checks. Reuse existing receipts; never create cash or alter subject fees. */
export async function applyAvailableStudentCredit(tx: Prisma.TransactionClient, studentId: string, actorId: string) {
  const payments = (await tx.studentPayment.findMany({ where: { studentId }, include: { allocations: true }, orderBy: [{ receivedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }] }))
    .filter(payment => roundMoney(payment.amount - payment.allocations.reduce((sum, allocation) => sum + allocation.amount, 0)) > 0);
  if (!payments.length) return 0;
  const invoices = await tx.invoice.findMany({ where: { studentId, status: "SENT" }, include: { items: true, allocations: true }, orderBy: [{ issueDate: "asc" }, { number: "asc" }] });
  const balances = invoices.map(invoice => ({ id: invoice.id, month: invoice.billingMonth, issueDate: invoice.issueDate.toISOString(), due: invoiceBalance(invoice).due }));
  let applied = 0;
  for (const payment of payments) {
    const available = roundMoney(payment.amount - payment.allocations.reduce((sum, allocation) => sum + allocation.amount, 0));
    if (available <= 0) continue;
    const entries = suggestOldest(available, balances).filter(entry => entry.amount > 0);
    if (!entries.length) break;
    const done = await allocate(tx, payment.id, studentId, entries, actorId);
    await writeAudit(tx, { entity: "Payment", entityId: payment.id, studentId, action: "CREDIT", actor: { id: actorId }, summary: `Applied existing credit automatically when issuing: ${done.join(", ")}` });
    for (const entry of entries) {
      const balance = balances.find(balance => balance.id === entry.invoiceId)!;
      balance.due = roundMoney(balance.due - entry.amount);
      applied = roundMoney(applied + entry.amount);
    }
  }
  return applied;
}

export async function studentAccount(studentId: string) {
  const [invoices, payments] = await Promise.all([
    prisma.invoice.findMany({ where: { studentId }, include: { items: true, allocations: true }, orderBy: [{ issueDate: "asc" }, { number: "asc" }] }),
    prisma.studentPayment.findMany({ where: { studentId }, include: { allocations: true, teacher: { select: { name: true } } }, orderBy: { receivedAt: "asc" } }),
  ]);
  const rows = invoices.map(i => ({ id: i.id, number: i.number, month: i.billingMonth, issueDate: i.issueDate, dueDate: i.dueDate, status: i.status, ...invoiceBalance(i) }));
  const credits = payments.map(p => ({ ...p, credit: roundMoney(p.amount - p.allocations.reduce((s, a) => s + a.amount, 0)) }));
  return { invoices: rows, payments: credits, outstanding: roundMoney(rows.filter(i => i.status !== "DRAFT").reduce((s, i) => s + i.due, 0)), credit: roundMoney(credits.reduce((s, p) => s + p.credit, 0)) };
}
