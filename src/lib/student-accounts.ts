import { myDay } from "./malaysia-date";
import { prisma } from "./db";
import crypto from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { invoiceBalance, money, roundMoney, suggestOldest } from "./teacher-calculation";
import { serializable, assertFinanceAccess, heldByTeacher } from "./teacher-service";
import { familyRequestKey } from "./payment-receipt";
import { receiptNo } from "./receipt-number";
import { isValidDateInput } from "./date-range";
import { writeAudit, auditMoney } from "./audit-log";
import { postPayment, postAllocation, postInvoice, removeSource, SOURCES } from "./accounting";
import { invoiceStatusFor } from "./lifecycles";

export type AllocationInput = { invoiceId: string; amount: number };
/**
 * Next printed receipt number. Runs inside the caller's serializable transaction, so two payments can't take the same number.
 * A cancelled payment is deleted, but its receipt may already be printed or sent, so its number is never reused: the
 * cancellation's activity-log line ("Cancelled payment receipt R-00120: …", written by cancelPayment) still counts.
 */
async function nextReceiptNumber(tx: Prisma.TransactionClient) {
  const live = (await tx.studentPayment.aggregate({ _max: { receiptNumber: true } }))._max.receiptNumber ?? 0;
  const [cancelled] = await tx.$queryRaw<{ n: number | null }[]>`SELECT max(substring(summary from 'receipt R-([0-9]+)')::int) AS n FROM "AuditLog" WHERE entity = 'Payment' AND action = 'DELETE'`;
  return Math.max(live, Number(cancelled?.n ?? 0)) + 1;
}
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
    const allocation = await tx.paymentAllocation.create({ data: { id: requestKey ? `credit:${requestKey}:${index}` : undefined, paymentId, invoiceId: invoice.id, amount: money(entry.amount), createdById: actorId } });
    const status = invoiceStatusFor(roundMoney(balance.due - entry.amount)), paid = status === "PAID";
    // Paid on the day the money was received, not the day it was recorded (credit received before the invoice was issued counts from the issue date).
    const paidOn = payment.receivedAt > invoice.issueDate ? payment.receivedAt : invoice.issueDate;
    await tx.invoice.update({ where: { id: invoice.id }, data: { status, paidAt: paid ? paidOn : null, paymentMethod: paid ? payment.method : null } });
    await postAllocation(tx, allocation.id);
    await postInvoice(tx, invoice.id);
    applied.push(`${auditMoney(entry.amount)} to #${invoice.number}${paid ? " (now paid)" : ""}`);
  }
  return applied;
}
export async function recordPayment(input: { requestKey: string; studentId: string; amount: number; receivedAt: string; method: string; reference: string; holder: string; teacherId: string | null; allocations: AllocationInput[]; actorId: string }) {
  money(input.amount);
  if (!input.requestKey || input.amount <= 0 || !isValidDateInput(input.receivedAt) || input.receivedAt > myDay() || !input.method.trim() || !["CENTRE", "TEACHER"].includes(input.holder)) throw new Error("Check the payment amount, date, method and destination.");
  if (input.holder === "TEACHER" && !input.teacherId) throw new Error("Choose the teacher who still holds these funds.");
  return serializable(async tx => {
    await assertFinanceAccess(tx, input.actorId, "account.manage");
    const previous = await tx.studentPayment.findUnique({ where: { requestKey: input.requestKey } });
    if (previous) {
      if (previous.studentId !== input.studentId || previous.amount !== input.amount || previous.holder !== input.holder || previous.teacherId !== input.teacherId || previous.method !== input.method.trim()) throw new Error("This submission was already saved with different details. Reload the account before recording another payment.");
      return previous;
    }
    if (input.teacherId && !(await tx.teacher.findUnique({ where: { id: input.teacherId } }))) throw new Error("Teacher no longer exists.");
    const payment = await tx.studentPayment.create({ data: { requestKey: input.requestKey, receiptNumber: await nextReceiptNumber(tx), studentId: input.studentId, amount: input.amount, receivedAt: new Date(`${input.receivedAt}T00:00:00+08:00`), method: input.method.trim(), reference: input.reference.trim() || null, holder: input.holder, teacherId: input.teacherId, createdById: input.actorId } });
    await postPayment(tx, payment.id);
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

/**
 * Super Admin only: removes a payment that was entered by mistake. The whole
 * receipt goes (every child's share of a family counter payment), with its
 * allocations, and any invoice it had settled returns to Unpaid. The audit log
 * keeps a full copy and the reason; the receipt number is never reused.
 * Blocked when a teacher has already handed over or kept the money.
 */
export async function cancelPayment(input: { paymentId: string; reason: string; actorId: string }) {
  const reason = input.reason.trim().slice(0, 500);
  if (reason.length < 5) throw new Error("Give a reason of at least 5 characters, so the next person understands why.");
  return serializable(async tx => {
    const actor = await tx.user.findUnique({ where: { id: input.actorId } });
    if (!actor?.active || actor.role !== "OWNER") throw new Error("Only the Super Admin can cancel a payment.");
    const first = await tx.studentPayment.findUnique({ where: { id: input.paymentId } });
    if (!first) throw new Error("This payment has already been cancelled. Reload the page.");
    const family = familyRequestKey(first);
    const payments = await tx.studentPayment.findMany({
      where: family ? { requestKey: { startsWith: `${family}:` } } : { id: first.id },
      include: { allocations: { include: { invoice: { select: { number: true } } } }, teacher: { select: { name: true } } },
    });
    const ids = payments.map(p => p.id);
    // Money a teacher took in class: cancelling must not leave them owing less than they already handed over or kept.
    const byTeacher = new Map<string, number>();
    for (const p of payments) if (p.holder === "TEACHER" && p.teacherId) byTeacher.set(p.teacherId, roundMoney((byTeacher.get(p.teacherId) ?? 0) + p.amount));
    for (const [teacherId, amount] of byTeacher) {
      if (roundMoney((await heldByTeacher(tx, teacherId)) - amount) < 0) throw new Error(`${payments.find(p => p.teacherId === teacherId)?.teacher?.name ?? "The teacher"} has already handed over or kept this money from their pay, so it can’t be cancelled here. Add a correction on their pay instead.`);
    }
    const invoiceIds = [...new Set(payments.flatMap(p => p.allocations.map(a => a.invoiceId)))];
    // The ledger entries go with the records (phase 3 turns this into reversals for closed months).
    await removeSource(tx, SOURCES.ALLOCATION, payments.flatMap(p => p.allocations.map(a => a.id)));
    await removeSource(tx, SOURCES.PAYMENT, ids);
    await tx.paymentAllocation.deleteMany({ where: { paymentId: { in: ids } } });
    const reopened: number[] = [];
    for (const invoiceId of invoiceIds) {
      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { items: true, allocations: true } });
      const total = roundMoney(invoice.items.reduce((s, i) => s + i.amount, 0));
      const paid = roundMoney(invoice.allocations.reduce((s, a) => s + a.amount, 0));
      const status = invoiceStatusFor(roundMoney(total - paid));
      if (invoice.status === "PAID" && status === "SENT") {
        await tx.invoice.update({ where: { id: invoiceId }, data: { status, paidAt: null, paymentMethod: null } });
        reopened.push(invoice.number);
      }
      await postInvoice(tx, invoiceId);
    }
    await tx.studentPayment.deleteMany({ where: { id: { in: ids } } });
    const day = (d: Date) => myDay(d);
    for (const p of payments) {
      const applied = p.allocations.map(a => `${auditMoney(a.amount)} from #${a.invoice.number}${reopened.includes(a.invoice.number) ? " (now unpaid)" : ""}`);
      await writeAudit(tx, { entity: "Payment", entityId: p.id, studentId: p.studentId, action: "DELETE", actor: { id: actor.id, name: actor.name }, reason,
        summary: `Cancelled payment receipt ${receiptNo(p)}: ${p.method} ${auditMoney(p.amount)} received ${day(p.receivedAt)}${p.holder === "TEACHER" ? ` (taken by ${p.teacher?.name ?? "teacher"})` : ""}${payments.length > 1 ? ` (part of a family payment of ${auditMoney(payments.reduce((s, x) => s + x.amount, 0))})` : ""}${applied.length ? `; removed ${applied.join(", ")}` : "; it was unused credit"}`,
        changes: [{ field: "payment", label: "Payment", from: `${receiptNo(p)} · ${auditMoney(p.amount)}${p.reference ? ` · ${p.reference}` : ""}`, to: "Cancelled" }] });
    }
    return { studentId: first.studentId, receipt: receiptNo(first), reopened };
  });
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

/**
 * One amount handed over at the counter for a whole family (siblings share the
 * parent mobile key). The money is split oldest service month first across
 * every child, and recorded as one StudentPayment per child, each allocated to
 * that child's own invoices, so per-student accounts, receipts and credit rules
 * are unchanged. All of it commits together or not at all.
 *
 * Money beyond what the family owes is kept as credit on one named child
 * (`creditStudentId`, required once there is extra and more than one child), never
 * split by guesswork. It rides on that child's payment as the unallocated part,
 * exactly like credit from a single-child payment, and is used when their next
 * invoice is issued.
 */
export async function recordFamilyPayment(input: { requestKey: string; familyKey: string; amount: number; receivedAt: string; method: string; reference: string; holder: string; teacherId: string | null; actorId: string; creditStudentId?: string | null }) {
  money(input.amount);
  if (!input.requestKey || input.requestKey.length > 100 || !input.familyKey || input.amount <= 0 || !isValidDateInput(input.receivedAt) || input.receivedAt > myDay() || !input.method.trim() || !["CENTRE", "TEACHER"].includes(input.holder)) throw new Error("Check the payment amount, date and method.");
  if (input.holder === "TEACHER" && !input.teacherId) throw new Error("Choose the teacher who still has this money.");
  return serializable(async tx => {
    await assertFinanceAccess(tx, input.actorId, "account.manage");
    const previous = await tx.studentPayment.findMany({ where: { requestKey: { startsWith: `${input.requestKey}:` } } });
    if (previous.length) {
      const total = roundMoney(previous.reduce((s, p) => s + p.amount, 0));
      if (total !== roundMoney(input.amount) || previous.some(p => p.method !== input.method.trim() || p.holder !== input.holder)) throw new Error("This payment was already saved with different details. Reload before taking another payment.");
      return previous.map(p => ({ id: p.id, studentId: p.studentId, amount: p.amount, receiptNumber: p.receiptNumber, credit: 0 }));
    }
    if (input.teacherId && !(await tx.teacher.findUnique({ where: { id: input.teacherId } }))) throw new Error("Teacher no longer exists.");
    const students = await tx.student.findMany({ where: { OR: [{ phoneKey: input.familyKey }, { id: input.familyKey }] }, select: { id: true } });
    if (!students.length) throw new Error("This family was not found. Search again.");
    const invoices = await tx.invoice.findMany({ where: { studentId: { in: students.map(s => s.id) }, status: { notIn: ["DRAFT", "PAID"] } }, include: { items: true, allocations: true } });
    const open = invoices.map(i => ({ id: i.id, studentId: i.studentId, month: i.billingMonth, issueDate: i.issueDate.toISOString(), due: invoiceBalance(i).due })).filter(i => i.due > 0);
    const owed = roundMoney(open.reduce((s, i) => s + i.due, 0));
    const extra = roundMoney(Math.max(0, input.amount - owed));
    const creditStudentId = extra > 0 ? (students.length === 1 ? students[0].id : input.creditStudentId || null) : null;
    if (extra > 0 && (!creditStudentId || !students.some(s => s.id === creditStudentId))) throw new Error(`That is ${auditMoney(extra)} more than the family owes. Choose which child keeps the extra as credit.`);
    const plan = suggestOldest(roundMoney(input.amount - extra), open).filter(e => e.amount > 0);
    const byStudent = new Map<string, AllocationInput[]>();
    for (const entry of plan) { const sid = open.find(i => i.id === entry.invoiceId)!.studentId; byStudent.set(sid, [...(byStudent.get(sid) ?? []), entry]); }
    if (creditStudentId && !byStudent.has(creditStudentId)) byStudent.set(creditStudentId, []);
    const created: { id: string; studentId: string; amount: number; receiptNumber: number | null; credit: number }[] = [];
    const receiptNumber = await nextReceiptNumber(tx); // one family payment, one receipt
    for (const [studentId, entries] of byStudent) {
      const credit = studentId === creditStudentId ? extra : 0;
      const amount = roundMoney(entries.reduce((s, e) => s + e.amount, 0) + credit);
      const payment = await tx.studentPayment.create({ data: { requestKey: `${input.requestKey}:${studentId}`, receiptNumber, studentId, amount, receivedAt: new Date(`${input.receivedAt}T00:00:00+08:00`), method: input.method.trim(), reference: input.reference.trim() || null, holder: input.holder, teacherId: input.teacherId, createdById: input.actorId } });
      await postPayment(tx, payment.id);
      const applied = await allocate(tx, payment.id, studentId, entries, input.actorId);
      await writeAudit(tx, { entity: "Payment", entityId: payment.id, studentId, action: "CREATE", actor: { id: input.actorId },
        summary: `Recorded ${payment.method} payment of ${auditMoney(amount)} received ${input.receivedAt} at the counter (family payment of ${auditMoney(input.amount)})${payment.holder === "TEACHER" ? " (held by teacher)" : ""}${applied.length ? `; applied ${applied.join(", ")}` : ""}${credit > 0 ? `; ${auditMoney(credit)} kept as credit` : ""}`,
        reason: payment.reference });
      created.push({ id: payment.id, studentId, amount, receiptNumber, credit });
    }
    return created;
  });
}
