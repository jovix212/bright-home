import crypto from "node:crypto";
import { prisma } from "./db";
import type { Prisma } from "@/generated/prisma/client";
import { calculateTeacher, retainedAllowance, fundMovementOut, type TeacherCalculation } from "./teacher-calculation";

export const teacherInclude = {
  subjectTags: { include: { subject: true } }, payArrangements: true, subjectRates: { include: { feePlan: true } },
  assignments: { include: { enrollment: { include: { student: true, feePlan: { include: { subject: true, rates: true } } } } } },
  statements: { include: { adjustments: true, settlement: true } },
} satisfies Prisma.TeacherInclude;
export type LoadedTeacher = Prisma.TeacherGetPayload<{ include: typeof teacherInclude }>;
export async function assertFinanceAccess(tx: Prisma.TransactionClient, actorId: string, key: string) {
  const actor = await tx.user.findUnique({ where: { id: actorId } });
  if (!actor?.active || actor.role === "TEACHER") throw new Error("Authorised finance staff must verify this action.");
  if (actor.role !== "OWNER" && !(await tx.rolePermission.findFirst({ where: { role: actor.role, permission: { key } } }))) throw new Error("Your finance permission changed. Ask admin to review it.");
}
export function teacherMonth(teacher: LoadedTeacher, month: string) {
  const approved = teacher.statements.find(s => s.month === month);
  const calc = approved ? approved.snapshot as unknown as TeacherCalculation : calculateTeacher(teacher, month);
  const adjustment = approved?.adjustments.reduce((s, a) => s + a.amount, 0) ?? 0;
  return { ...calc, adjustment, payable: Math.round((calc.gross + adjustment) * 100) / 100, approved: approved ?? null,
    fingerprint: crypto.createHash("sha256").update(JSON.stringify(calc)).digest("hex") };
}
export async function serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let i = 0; i < 3; i++) {
    try { return await prisma.$transaction(fn, { isolationLevel: "Serializable", maxWait: 10000, timeout: 30000 }); }
    catch (error) { if ((error as { code?: string }).code !== "P2034" || i === 2) throw error; }
  }
  throw new Error("Data changed while saving. Reload and try again.");
}
export async function assertTeacherEditable(tx: Prisma.TransactionClient, teacherId: string, fromMonth: string) {
  if (await tx.teacherStatement.findFirst({ where: { teacherId, month: { gte: fromMonth } } })) throw new Error("This change affects an approved statement. Choose a month after the approved periods; use an explicit adjustment for a past correction.");
}
// One canonical end-month write for legacy and contextual history entry points.
// Input validation and the serializable transaction belong to the caller.
export async function endTeacherTeachingAssignment(tx: Prisma.TransactionClient, actorId: string, data: { id: string; endMonth: string }) {
  await assertFinanceAccess(tx, actorId, "teacher.assign");
  const assignment = await tx.teachingAssignment.findUniqueOrThrow({ where: { id: data.id } });
  if (data.endMonth <= assignment.startMonth || (assignment.endMonth && data.endMonth > assignment.endMonth)) throw new Error("Choose an end month after the first month, no later than an existing end month.");
  await assertTeacherEditable(tx, assignment.teacherId, data.endMonth);
  await tx.teachingAssignment.update({ where: { id: assignment.id }, data: { endMonth: data.endMonth } });
  return { assignmentId: assignment.id, endMonth: data.endMonth };
}
export async function heldByTeacher(tx: Prisma.TransactionClient, teacherId: string) {
  const [incoming, movements] = await Promise.all([
    tx.studentPayment.aggregate({ where: { teacherId, holder: "TEACHER" }, _sum: { amount: true } }),
    tx.teacherFundMovement.findMany({ where: { teacherId }, select: { kind: true, amount: true } }),
  ]);
  return Math.round(((incoming._sum.amount ?? 0) - movements.reduce((s, m) => s + fundMovementOut(m), 0)) * 100) / 100;
}
export async function retainedAvailableOn(tx: Prisma.TransactionClient, teacherId: string, date: string) {
  const [payments, movements] = await Promise.all([
    tx.studentPayment.findMany({ where: { teacherId, holder: "TEACHER" }, select: { amount: true, receivedAt: true } }),
    tx.teacherFundMovement.findMany({ where: { teacherId }, select: { kind: true, amount: true, date: true } }),
  ]);
  const day = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return retainedAllowance([...payments.map(p => ({ date: day(p.receivedAt), amount: p.amount })), ...movements.map(m => ({ date: day(m.date), amount: -fundMovementOut(m) }))], date);
}
