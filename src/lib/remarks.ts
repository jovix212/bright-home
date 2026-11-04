/**
 * Read/unread for student remarks. Each person has one "last read" time per
 * student; remarks written after it by someone else count as new. Remarks
 * older than NEW_WINDOW_DAYS never count, so a new account doesn't start with
 * every old note marked unread.
 */
import { prisma } from "./db";
import { currentMonth, shiftMonth } from "./teacher-calculation";

type Viewer = { id: string; role: string };
export const NEW_WINDOW_DAYS = 30;

const windowStart = () => new Date(Date.now() - NEW_WINDOW_DAYS * 864e5);

/** Students whose TEAM remarks a teacher can read: taught recently or billed by them. */
async function teacherStudentIds(userId: string) {
  const month = currentMonth();
  const [teacher, billing] = await Promise.all([
    prisma.teacher.findUnique({ where: { userId }, select: { id: true } }),
    prisma.studentBillingAccess.findMany({ where: { userId }, select: { studentId: true } }),
  ]);
  const taught = teacher ? await prisma.teachingAssignment.findMany({
    where: { teacherId: teacher.id, startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: shiftMonth(month, -3) } }] },
    select: { enrollment: { select: { studentId: true } } },
  }) : [];
  return [...new Set([...taught.map(t => t.enrollment.studentId), ...billing.map(b => b.studentId)])];
}

/** Teachers may read and write TEAM remarks for students they teach or bill. */
export async function teacherCanUseRemarks(userId: string, studentId: string) {
  return (await teacherStudentIds(userId)).includes(studentId);
}

/** True when the remark should carry a "New" marker for this viewer. */
export function isNewRemark(remark: { authorId: string | null; createdAt: Date }, viewerId: string, readAt: Date | null) {
  return remark.authorId !== viewerId && remark.createdAt >= windowStart() && (!readAt || remark.createdAt > readAt);
}

export async function lastRemarkRead(userId: string, studentId: string) {
  return (await prisma.remarkRead.findUnique({ where: { userId_studentId: { userId, studentId } }, select: { readAt: true } }))?.readAt ?? null;
}

export type UnreadRemark = { id: string; studentId: string; studentName: string; authorName: string; authorRole: string; body: string; createdAt: Date };

/** Unread remarks across every student the viewer can read, newest first. */
export async function unreadRemarks(viewer: Viewer): Promise<{ total: number; students: number; latest: UnreadRemark[] }> {
  const teacher = viewer.role === "TEACHER";
  const studentIds = teacher ? await teacherStudentIds(viewer.id) : null;
  if (studentIds && !studentIds.length) return { total: 0, students: 0, latest: [] };
  const [remarks, reads] = await Promise.all([
    prisma.studentRemark.findMany({
      where: { createdAt: { gte: windowStart() }, OR: [{ authorId: null }, { authorId: { not: viewer.id } }], ...(studentIds ? { studentId: { in: studentIds }, audience: "TEAM" } : {}) },
      orderBy: { createdAt: "desc" }, take: 500,
      select: { id: true, studentId: true, authorId: true, authorName: true, authorRole: true, body: true, createdAt: true, student: { select: { name: true } } },
    }),
    prisma.remarkRead.findMany({ where: { userId: viewer.id }, select: { studentId: true, readAt: true } }),
  ]);
  const readAt = new Map(reads.map(r => [r.studentId, r.readAt]));
  const unread = remarks.filter(r => isNewRemark(r, viewer.id, readAt.get(r.studentId) ?? null));
  return {
    total: unread.length,
    students: new Set(unread.map(r => r.studentId)).size,
    latest: unread.slice(0, 6).map(({ student, ...r }) => ({ ...r, studentName: student.name })),
  };
}

/** Records that the viewer has seen this student's remarks up to `seenAt` (the
 *  moment the page was drawn), so a remark posted while they were reading stays new. */
export async function markRemarksRead(userId: string, studentId: string, seenAt: Date) {
  const readAt = new Date(Math.min(seenAt.getTime(), Date.now()));
  const updated = await prisma.remarkRead.updateMany({ where: { userId, studentId, readAt: { lt: readAt } }, data: { readAt } });
  if (!updated.count) await prisma.remarkRead.createMany({ data: [{ userId, studentId, readAt }], skipDuplicates: true });
}
