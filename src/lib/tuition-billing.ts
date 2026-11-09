import crypto from "node:crypto";
import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { eligibleMonth, effectiveRate, lineAmount, validMonth } from "./tuition-calculation";
import { FEATURES } from "@/config/features";
import { applyAvailableStudentCredit } from "./student-accounts";
import { postInvoice } from "./accounting";
import { writeAudit, auditMoney } from "./audit-log";
import { INVOICE_START } from "./lifecycles";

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
  return monthlyPreviewFor(student, month);
}

type BillableStudent = Prisma.StudentGetPayload<{ include: { enrollments: { include: { feePlan: { include: { subject: true; rates: true } } } } } }>;

/** Pure fee calculation shared by the single and batch readers, so both produce
 *  the same fingerprint that issueMonthly re-checks inside its transaction. */
function monthlyPreviewFor(student: BillableStudent, month: string): MonthlyPreview {
  const studentId = student.id;
  const seen = new Set<string>();
  const lines = student.enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month))
    .sort((a, b) => a.feePlan.label.localeCompare(b.feePlan.label)).map(e => {
      if (seen.has(e.subjectId)) throw new Error("Same subject twice this month. Remove one in the student’s Subjects tab.");
      seen.add(e.subjectId);
      if (!e.feePlan.active || !e.feePlan.subject.active || e.subjectId !== e.feePlan.subjectId) throw new Error("This subject or its fee is switched off. Check Settings → Subject fees.");
      const rate = effectiveRate(e.feePlan.rates, month);
      if (!rate) throw new Error(`No fee set for ${e.feePlan.label} in ${monthLabel(month)}. Add it in Settings → Subject fees.`);
      return { description: `${e.feePlan.label} — ${monthLabel(month)}`, unitPrice: rate.amount, quantity: 1,
        amount: lineAmount(rate.amount, 1), enrollmentId: e.id, rateId: rate.id };
    });
  if (!lines.length) throw new Error("No subjects this month.");
  return { studentId, studentName: student.name, billingMonth: month, lines,
    total: Math.round(lines.reduce((sum, l) => sum + l.amount, 0) * 100) / 100,
    fingerprint: crypto.createHash("sha256").update(JSON.stringify(lines)).digest("hex") };
}

/** Preview a whole month in three queries instead of two per student. Errors are
 *  returned per student, exactly as the single-student preview reports them. */
export async function previewMonthlyBatch(studentIds: string[], month: string, db: Prisma.TransactionClient = prisma): Promise<MonthlyPreview[]> {
  if (!validMonth(month)) throw new Error("Choose a valid billing month.");
  if (!studentIds.length) return [];
  const [students, existing] = await Promise.all([
    db.student.findMany({ where: { id: { in: studentIds }, active: true }, include: { enrollments: { include: { feePlan: { include: { subject: true, rates: true } } } } } }),
    db.invoice.findMany({ where: { studentId: { in: studentIds }, billingMonth: month }, select: { id: true, studentId: true } }),
  ]);
  const invoiced = new Map(existing.map(invoice => [invoice.studentId, invoice.id]));
  return students.map(student => {
    const existingId = invoiced.get(student.id);
    if (existingId) return { studentId: student.id, studentName: student.name, billingMonth: month, lines: [], total: 0, fingerprint: "", existingId };
    try { return monthlyPreviewFor(student, month); }
    catch (error) { return { studentId: student.id, studentName: student.name, billingMonth: month, lines: [], total: 0, fingerprint: "", error: error instanceof Error ? error.message : "Unable to preview student fees." }; }
  });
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
          createdById: input.userId, status: INVOICE_START.monthly,
          items: { create: [
            ...preview.lines.map((line, sortOrder) => ({ ...line, kind: "SUBJECT", sortOrder })),
            ...extras.map((line, i) => ({ ...line, kind: "MISC", sortOrder: preview.lines.length + i })),
          ] },
        } });
        await writeAudit(tx, { entity: "Invoice", entityId: invoice.id, studentId: input.studentId, action: "CREATE", actor: { id: input.userId },
          summary: `Issued monthly invoice #${invoiceCounter} for ${input.month}: ${auditMoney(preview.total + extras.reduce((s, e) => s + e.amount, 0))}${extras.length ? ` incl. ${extras.length} extra charge${extras.length === 1 ? "" : "s"}` : ""}` });
        await postInvoice(tx, invoice.id);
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

function monthLabel(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "long", year: "numeric", timeZone: "UTC" });
}
