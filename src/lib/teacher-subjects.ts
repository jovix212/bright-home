import type { Prisma } from "@/generated/prisma/client";
import { currentMonth } from "./teacher-calculation";
export async function saveTeacherSubjects(tx: Prisma.TransactionClient, teacherId: string, subjectIds: string[]) {
  if (new Set(subjectIds).size !== subjectIds.length || subjectIds.length > 100) throw new Error("Choose each subject once.");
  const valid = await tx.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true } });
  if (valid.length !== subjectIds.length) throw new Error("A teaching subject no longer exists. Reload and try again.");
  const ongoing = await tx.teachingAssignment.findFirst({ where: { teacherId, OR: [{ endMonth: null }, { endMonth: { gt: currentMonth() } }], enrollment: { subjectId: { notIn: subjectIds }, OR: [{ endMonth: null }, { endMonth: { gt: currentMonth() } }] } }, include: { enrollment: { include: { subject: true } } } });
  if (ongoing) throw new Error(`End or transfer ongoing ${ongoing.enrollment.subject.name} assignments before removing that subject tag.`);
  await tx.teacherSubject.deleteMany({ where: { teacherId, subjectId: { notIn: subjectIds } } });
  if (subjectIds.length) await tx.teacherSubject.createMany({ data: subjectIds.map(subjectId => ({ teacherId, subjectId })), skipDuplicates: true });
}
