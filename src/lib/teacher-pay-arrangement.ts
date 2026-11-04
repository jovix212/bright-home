import type { Prisma } from "@/generated/prisma/client";
import { assertFinanceAccess, assertTeacherEditable } from "./teacher-service";
import { eligibleMonth } from "./tuition-calculation";

export type TeacherPayArrangementInput = { teacherId: string; effectiveMonth: string; mode: "COMMISSION" | "SALARY"; salary: number };

export async function saveDatedTeacherPayArrangement(tx: Prisma.TransactionClient, actorId: string, input: TeacherPayArrangementInput) {
  await assertFinanceAccess(tx, actorId, "teacher.rules.manage");
  await assertTeacherEditable(tx, input.teacherId, input.effectiveMonth);
  const teacher = await tx.teacher.findUniqueOrThrow({ where: { id: input.teacherId } });
  if (!eligibleMonth(teacher.startMonth, teacher.endMonth, input.effectiveMonth)) throw new Error("Choose a month within the teacher's employment period.");
  const data = { ...input, salary: input.mode === "SALARY" ? input.salary : 0 };
  const existing = await tx.teacherPayArrangement.findUnique({ where: { teacherId_effectiveMonth: { teacherId: data.teacherId, effectiveMonth: data.effectiveMonth } } });
  if (existing) {
    if (existing.mode !== data.mode || existing.salary !== data.salary) throw new Error("A different pay arrangement is already saved for this month. Choose a later effective month to retain history.");
  } else await tx.teacherPayArrangement.create({ data });
  return { teacherId: data.teacherId, effectiveMonth: data.effectiveMonth };
}
