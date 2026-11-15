import { prisma } from "./db";
import { getCurrentUser, requireUser, hasPermission } from "./auth";
import { attendanceOnlyTeacher } from "./teacher-attendance-access";
import { requireFeature } from "@/config/feature-guards";
import { eligibleMonth } from "./tuition-calculation";

/**
 * Staff with attendance.manage act on any class; a teacher only on classes they teach or cover.
 * A teacher may also come in through the attendance-only sign-in (Teacher ID + mobile, see
 * teacher-attendance-access.ts): `limited` is then true and nothing else in the system is open to them.
 * Forms on the /teacher pages send `via=teacher`, which selects that sign-in first.
 */
export async function attendanceActor(fromTeacherPage = false) {
  requireFeature("teachers");
  // A request sent from the /teacher pages acts as that teacher even when the same browser is also
  // signed in as staff or owner; otherwise the staff sign-in would be used and ask for a class teacher.
  const full = fromTeacherPage ? null : await getCurrentUser();
  if (!full) {
    const teacher = await attendanceOnlyTeacher();
    if (teacher) return { user: { id: teacher.userId ?? `teacher:${teacher.id}`, name: teacher.name }, ownTeacherId: teacher.id as string | null, manager: false, limited: true };
  }
  const user = await requireUser();
  if (user.role === "TEACHER") {
    const own = await prisma.teacher.findUnique({ where: { userId: user.id } });
    if (!own) throw new Error("Your sign-in is not linked to a teacher profile.");
    return { user: { id: user.id, name: user.name }, ownTeacherId: own.id as string | null, manager: false, limited: false };
  }
  if (!(await hasPermission(user, "attendance.manage"))) throw new Error("Your role cannot manage attendance.");
  return { user: { id: user.id, name: user.name }, ownTeacherId: null, manager: true, limited: false };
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

