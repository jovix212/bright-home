import crypto from "node:crypto";
import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { eligibleMonth, effectiveRate, lineAmount, validMonth } from "./tuition-calculation";
import { FEATURES } from "@/config/features";
import { applyAvailableStudentCredit } from "./student-accounts";
import { writeAudit, auditMoney } from "./audit-log";

export type SubjectLine = {
  description: string; unitPrice: number; quantity: number; amount: number;
  enrollmentId: string; rateId: string;
};
export type MonthlyPreview = {
  studentId: string; studentName: string; billingMonth: string;
  lines: SubjectLine[]; total: number; fingerprint: string;
  existingId?: string; error?: string;
};
export type MiscLine = { description: string; unitPrice: number; quantity: number };

export async function resolveMonthly(studentId: string, month: string, db: Prisma.TransactionClient = prisma): Promise<MonthlyPreview> {
  if (!validMonth(month)) throw new Error("Choose a valid billing month.");
  const student = await db.student.findUnique({ where: { id: studentId }, include: {
    enrollments: { include: { feePlan: { include: { subject: true, rates: true } } } },
  } });
  if (!student || !student.active) throw new Error("Student is missing or inactive.");
  const existing = await db.invoice.findFirst({ where: { studentId, billingMonth: month }, select: { id: true } });
  if (existing) return { studentId, studentName: student.name, billingMonth: month, lines: [], total: 0, fingerprint: "", existingId: existing.id };
  const seen = new Set<string>();
  const lines = student.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month))
    .sort((a, b) => a.feePlan.label.localeCompare(b.feePlan.label)).map(e => {
      if (seen.has(e.subjectId)) throw new Error("Conflicting subject enrolments. Ask admin to correct them.");
      seen.add(e.subjectId);
      if (!e.feePlan.active || !e.feePlan.subject.active || e.subjectId !== e.feePlan.subjectId) throw new Error("A subject price tag is inactive or invalid. Ask admin to correct it.");
      const rate = effectiveRate(e.feePlan.rates, month);
      if (!rate) throw new Error(`No price for ${e.feePlan.label} in ${month}.`);
      return { description: `${e.feePlan.label} — ${month}`, unitPrice: rate.amount, quantity: 1,
        amount: lineAmount(rate.amount, 1), enrollmentId: e.id, rateId: rate.id };
    });
  if (!lines.length) throw new Error("No eligible subject enrolments for this month.");
  return { studentId, studentName: student.name, billingMonth: month, lines,
    total: Math.round(lines.reduce((sum, l) => sum + l.amount, 0) * 100) / 100,
    fingerprint: crypto.createHash("sha256").update(JSON.stringify(lines)).digest("hex") };
}

export async function issueMonthly(input: {
  studentId: string; month: string; fingerprint: string; extras: MiscLine[];
  issueDate: Date; dueDate: Date | null; notes: string | null; userId: string;
}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(async tx => {
        const actor = await tx.user.findUnique({ where: { id: input.userId } });
        if (!actor?.active) throw new Error("Your account is inactive. Sign in again.");
        if (actor.role !== "OWNER") {
          const grants = actor.role === "TEACHER"
            ? await tx.userPermission.findMany({ where: { userId: actor.id }, include: { permission: true } })
            : await tx.rolePermission.findMany({ where: { role: actor.role }, include: { permission: true } });
          const keys = grants.map(g => g.permission.key);
          if (!keys.includes("invoice.monthly.create") || (input.extras.length && !keys.includes("invoice.misc.add"))) throw new Error("Your billing permission changed. Ask admin to review it.");
          if (actor.role === "TEACHER" && !(await tx.studentBillingAccess.findFirst({ where: { userId: actor.id, studentId: input.studentId } }))) throw new Error("This student is no longer assigned to you.");
        }
        const preview = await resolveMonthly(input.studentId, input.month, tx);
        if (preview.existingId) return { id: preview.existingId, existing: true };
        if (preview.fingerprint !== input.fingerprint) throw new Error("Subject prices or enrolments changed. Preview again before issuing.");
        const extras = input.extras.map(e => ({ ...e, amount: lineAmount(e.unitPrice, e.quantity) }));
        const { invoiceCounter } = await tx.orgSettings.update({ where: { id: 1 }, data: { invoiceCounter: { increment: 1 } } });
        const invoice = await tx.invoice.create({ data: {
          studentId: input.studentId, billingMonth: input.month, number: invoiceCounter,
          issueDate: input.issueDate, dueDate: input.dueDate, notes: input.notes,
          createdById: input.userId, status: "SENT",
          items: { create: [
            ...preview.lines.map((line, sortOrder) => ({ ...line, kind: "SUBJECT", sortOrder })),
            ...extras.map((line, i) => ({ ...line, kind: "MISC", sortOrder: preview.lines.length + i })),
          ] },
        } });
        await writeAudit(tx, { entity: "Invoice", entityId: invoice.id, studentId: input.studentId, action: "CREATE", actor: { id: input.userId },
          summary: `Issued monthly invoice #${invoiceCounter} for ${input.month}: ${auditMoney(preview.total + extras.reduce((s, e) => s + e.amount, 0))}${extras.length ? ` incl. ${extras.length} extra charge${extras.length === 1 ? "" : "s"}` : ""}` });
        if (FEATURES.studentAccounts) await applyAvailableStudentCredit(tx, input.studentId, input.userId);
        return { id: invoice.id, existing: false };
      }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 30000 });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === "P2002") {
        const existing = await prisma.invoice.findFirst({ where: { studentId: input.studentId, billingMonth: input.month }, select: { id: true } });
        if (existing) return { id: existing.id, existing: true };
      }
      if (code === "P2034" && attempt < 2) continue;
      throw error;
    }
  }
  throw new Error("Invoice creation conflicted. Please try again.");
}
