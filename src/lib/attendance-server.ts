import { prisma } from "./db";
import { requireUser, hasPermission } from "./auth";
import { requireFeature } from "@/config/feature-guards";
import { eligibleMonth } from "./tuition-calculation";

/** Staff with attendance.manage act on any class; a teacher only on classes they teach or cover. */
export async function attendanceActor() {
  requireFeature("teachers");
  const user = await requireUser();
  if (user.role === "TEACHER") {
    const own = await prisma.teacher.findUnique({ where: { userId: user.id } });
    if (!own) throw new Error("Your sign-in is not linked to a teacher profile.");
    return { user, ownTeacherId: own.id as string | null, manager: false };
  }
  if (!(await hasPermission(user, "attendance.manage"))) throw new Error("Your role cannot manage attendance.");
  return { user, ownTeacherId: null, manager: true };
}

/** Students on a class roster for the session's month, from dated assignments. */
export async function sessionRoster(teacherId: string, feePlanId: string, date: string) {
  const month = date.slice(0, 7);
  const rows = await prisma.teachingAssignment.findMany({
    where: { teacherId, enrollment: { feePlanId } },
    include: { enrollment: { include: { student: { select: { id: true, name: true, studentCode: true, status: true } } } } },
  });
  return rows.filter(a => eligibleMonth(a.startMonth, a.endMonth, month) && eligibleMonth(a.enrollment.startMonth, a.enrollment.endMonth, month))
    .map(a => ({ studentId: a.enrollment.studentId, enrollmentId: a.enrollment.id, ...a.enrollment.student }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

