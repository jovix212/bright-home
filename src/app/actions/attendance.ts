"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { attendanceActor, sessionRoster } from "@/lib/attendance-server";
import type { ContextMutationState } from "@/lib/context-forms";
import { ATTENDANCE_LABELS, isAttendanceStatus, isSessionKind, validTime } from "@/lib/attendance";
import { validIsoDate } from "@/lib/student-lifecycle";
import { writeAudit } from "@/lib/audit";
import { setFlash } from "@/lib/flash";
import { CLASS, canMove } from "@/lib/lifecycles";
import { myDay } from "@/lib/malaysia-date";

type State = ContextMutationState<{ sessionId: string }>;

export async function createClassSession(_prev: State, form: FormData): Promise<State> {
  let actor;
  try { actor = await attendanceActor(form.get("via") === "teacher"); } catch (e) { return { status: "error", message: (e as Error).message }; }
  const teacherId = actor.ownTeacherId && !actor.manager ? actor.ownTeacherId : String(form.get("teacherId") ?? "");
  const taughtById = actor.manager ? String(form.get("taughtById") ?? "") || teacherId : actor.ownTeacherId!;
  const feePlanId = String(form.get("feePlanId") ?? "");
  const date = String(form.get("date") ?? "");
  const startTime = String(form.get("startTime") ?? "").trim();
  let kind = String(form.get("kind") ?? "REGULAR");
  const note = String(form.get("note") ?? "").trim().slice(0, 500) || null;
  const errors: Record<string, string> = {};
  if (!teacherId) errors.teacherId = "Choose the class teacher.";
  if (!feePlanId) errors.feePlanId = "Choose the class.";
  if (!validIsoDate(date)) errors.date = "Choose the class date.";
  else if (date > myDay()) errors.date = "That date is in the future. Choose today or an earlier date.";
  if (!validTime(startTime)) errors.startTime = "Use 24-hour time, e.g. 15:30.";
  if (!isSessionKind(kind)) errors.kind = "Choose a class type.";
  // The class teacher and the type have no box of their own on a teacher's form, so their message is shown in full.
  if (Object.keys(errors).length) return { status: "error", message: errors.teacherId && !actor.manager ? errors.teacherId : Object.keys(errors).every(k => k === "teacherId" || k === "kind") ? Object.values(errors).join(" ") : "Please fix the highlighted fields.", fieldErrors: errors };
  if (taughtById !== teacherId) kind = "REPLACEMENT";
  const roster = await sessionRoster(teacherId, feePlanId, date);
  if (!roster.length && kind !== "SPECIAL") return { status: "error", message: "No students are assigned to this teacher for that class in that month. Check Teaching assignments, or record it as a special class." };
  const [teacher, taughtBy] = await Promise.all([prisma.teacher.findUnique({ where: { id: teacherId } }), prisma.teacher.findUnique({ where: { id: taughtById } })]);
  if (!teacher || !taughtBy) return { status: "error", message: "Teacher not found." };
  try {
    const session = await prisma.$transaction(async tx => {
      const s = await tx.classSession.create({ data: { teacherId, taughtById, feePlanId, date, startTime, kind, note, createdById: actor.user.id } });
      if (taughtById !== teacherId) await writeAudit(tx, { entity: "ClassSession", entityId: s.id, action: "REPLACEMENT", summary: `${taughtBy.name} replaced ${teacher.name} on ${date}`, reason: note, actor: actor.user });
      return s;
    });
    revalidatePath("/attendance"); revalidatePath("/teacher");
    return { status: "success", result: { sessionId: session.id } };
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      const existing = await prisma.classSession.findFirst({ where: { teacherId, feePlanId, date, startTime } });
      if (existing) return { status: "success", result: { sessionId: existing.id } };
    }
    return { status: "error", message: "The class could not be saved. Reload and try again." };
  }
}

async function loadSessionFor(sessionId: string, fromTeacherPage: boolean) {
  const actor = await attendanceActor(fromTeacherPage);
  const session = await prisma.classSession.findUnique({ where: { id: sessionId } });
  if (!session) throw new Error("Class not found.");
  if (!actor.manager && session.teacherId !== actor.ownTeacherId && session.taughtById !== actor.ownTeacherId) throw new Error("You can only mark classes you teach or cover.");
  return { actor, session };
}

export async function saveAttendance(_prev: State, form: FormData): Promise<State> {
  const sessionId = String(form.get("sessionId") ?? "");
  let ctx;
  try { ctx = await loadSessionFor(sessionId, form.get("via") === "teacher"); } catch (e) { return { status: "error", message: (e as Error).message }; }
  const { actor, session } = ctx;
  const cancelledMessage = "This class was cancelled. Restore it before marking attendance.";
  if (!canMove(CLASS.cancel, session.status)) return { status: "error", message: cancelledMessage };
  const roster = await sessionRoster(session.teacherId, session.feePlanId, session.date);
  const existing = await prisma.attendanceRecord.findMany({ where: { sessionId } });
  const allowed = new Map(roster.map(r => [r.studentId, r.enrollmentId as string | null]));
  for (const r of existing) if (!allowed.has(r.studentId)) allowed.set(r.studentId, r.enrollmentId);
  const marks: { studentId: string; status: string; note: string | null }[] = [];
  for (const [studentId] of allowed) {
    const status = String(form.get(`status:${studentId}`) ?? "");
    if (!status) continue;
    if (!isAttendanceStatus(status)) return { status: "error", message: "Choose Present, Late, Absent or Excused." };
    marks.push({ studentId, status, note: String(form.get(`note:${studentId}`) ?? "").trim().slice(0, 300) || null });
  }
  if (!marks.length) return { status: "error", message: "Mark at least one student." };
  // A mark changed after it was first saved goes into the activity log with its old and new value.
  const before = new Map(existing.map(r => [r.studentId, r.status]));
  const changed = marks.filter(m => before.has(m.studentId) && before.get(m.studentId) !== m.status);
  const reason = String(form.get("changeReason") ?? "").trim().slice(0, 300) || null;
  const label = (v: string | undefined) => (v && isAttendanceStatus(v) ? ATTENDANCE_LABELS[v] : v ?? "");
  const saved = await prisma.$transaction(async tx => {
    // Checked again here: the class may have been cancelled since the page loaded.
    const [live] = await tx.$queryRaw<{ status: string }[]>`SELECT "status" FROM "ClassSession" WHERE "id" = ${sessionId} FOR UPDATE`;
    if (!live || !canMove(CLASS.cancel, live.status)) return false;
    for (const m of marks) await tx.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId, studentId: m.studentId } },
      create: { sessionId, studentId: m.studentId, enrollmentId: allowed.get(m.studentId) ?? null, status: m.status, note: m.note, markedById: actor.user.id },
      update: { status: m.status, note: m.note, markedById: actor.user.id, markedAt: new Date() },
    });
    for (const m of changed) await writeAudit(tx, { entity: "Attendance", entityId: sessionId, studentId: m.studentId, action: "UPDATE",
      summary: `Changed attendance for ${session.date}`,
      changes: [{ field: "status", label: "Attendance", from: label(before.get(m.studentId)), to: label(m.status) }], reason, actor: actor.user });
    return true;
  });
  if (!saved) return { status: "error", message: cancelledMessage };
  revalidatePath(`/attendance/${sessionId}`); revalidatePath(`/teacher/class/${sessionId}`);
  revalidatePath("/attendance"); revalidatePath("/teacher");
  return { status: "success", result: { sessionId } };
}

/** One step from the register (Leo, 28 Nov): pick the class, tick who came, save. The class is
 *  recorded on that first save; a class already recorded for that day is reused, never doubled. */
export async function recordClassAttendance(prev: State, form: FormData): Promise<State> {
  if (![...form.keys()].some(key => key.startsWith("status:") && String(form.get(key) ?? ""))) return { status: "error", message: "Mark at least one student." };
  if (!String(form.get("sessionId") ?? "")) {
    const created = await createClassSession(prev, form);
    if (created.status !== "success") return created;
    form.set("sessionId", created.result.sessionId);
  }
  return saveAttendance(prev, form);
}

export async function setSessionCancelled(form: FormData) {
  const sessionId = String(form.get("sessionId") ?? "");
  const cancel = form.get("cancel") === "yes";
  const reason = String(form.get("reason") ?? "").trim().slice(0, 300);
  const { actor, session } = await loadSessionFor(sessionId, form.get("via") === "teacher");
  const move = cancel ? CLASS.cancel : CLASS.restore;
  // A page opened before someone else cancelled or restored the class must not log the same change twice.
  const moved = await prisma.$transaction(async tx => {
    const { count } = await tx.classSession.updateMany({ where: { id: session.id, status: { in: [...move.from] } }, data: { status: move.to, note: cancel && reason ? reason : session.note } });
    if (count) await writeAudit(tx, { entity: "ClassSession", entityId: session.id, action: cancel ? "CANCEL" : "RESTORE", summary: `${cancel ? "Cancelled" : "Restored"} class on ${session.date}`, reason: reason || null, actor: actor.user });
    return count > 0;
  });
  revalidatePath("/attendance"); revalidatePath("/teacher");
  // The attendance-only page has no toast area; the class page itself shows the new state.
  if (actor.limited) redirect(`/teacher/class/${session.id}`);
  await setFlash(!moved ? (cancel ? "This class was already cancelled" : "This class was already restored") : cancel ? "Class marked as cancelled" : "Class restored", "info");
  redirect(`/attendance/${session.id}`);
}
