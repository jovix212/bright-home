import type { Prisma } from "@/generated/prisma/client";
import { assertFinanceAccess, assertTeacherEditable } from "./teacher-service";

export type TeacherCommissionInput = {
  teacherId: string;
  effectiveMonth: string;
  rates: { feePlanId: string; mode: "PERCENT" | "FIXED"; value: number }[];
};

// Shared by full teacher setup and contextual recovery. The caller owns the
// serializable transaction and input validation; neither entry can bypass the
// current permission, approved-period or dated-history checks below.
export async function saveTeacherCommission(tx: Prisma.TransactionClient, actorId: string, data: TeacherCommissionInput) {
  await assertFinanceAccess(tx, actorId, "teacher.rules.manage");
  await assertTeacherEditable(tx, data.teacherId, data.effectiveMonth);
  for (const rate of data.rates) {
    if (rate.mode === "PERCENT" && rate.value > 100) throw new Error("Percentage must be between 0 and 100.");
    if (!(await tx.feePlan.findFirst({ where: { id: rate.feePlanId, active: true, subject: { active: true, teachers: { some: { teacherId: data.teacherId } } } } }))) throw new Error("Choose an active fee for one of this teacher’s tagged subjects. Reload the table.");
    const existing = await tx.teacherSubjectRate.findUnique({ where: { teacherId_feePlanId_effectiveMonth: { teacherId: data.teacherId, feePlanId: rate.feePlanId, effectiveMonth: data.effectiveMonth } } });
    if (existing) {
      if (existing.mode !== rate.mode || existing.value !== rate.value) throw new Error("A different rule is already saved for this month. Add a new effective month to retain history.");
    } else await tx.teacherSubjectRate.create({ data: { ...rate, teacherId: data.teacherId, effectiveMonth: data.effectiveMonth } });
  }
  return { teacherId: data.teacherId, effectiveMonth: data.effectiveMonth };
}
