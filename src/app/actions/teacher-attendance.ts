"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requestDetails } from "@/lib/audit";
import { requireFeature } from "@/config/feature-guards";
import { phoneKey } from "@/lib/student-lifecycle";
import { isTeacherCode } from "@/lib/teacher-code";
import {
  ATTEND_MAX_PER_IP, ATTEND_MAX_PER_TEACHER, ATTEND_PREFIX, ATTEND_WINDOW_MS, endAttendanceSession, startAttendanceSession, teachingEnded,
} from "@/lib/teacher-attendance-access";

export type TeacherAttendanceState = { error?: string };

const NOT_FOUND = "That Teacher ID and mobile number don't match. Check both, or ask the office.";

/**
 * Public: a teacher enters their Teacher ID and the mobile number the centre holds for them.
 * A match opens the attendance-only pages for their own classes. Every try is recorded and
 * repeated failures are paused for 15 minutes. Pay and student details need the password sign-in.
 */
export async function startTeacherAttendance(_prev: TeacherAttendanceState, form: FormData): Promise<TeacherAttendanceState> {
  requireFeature("teachers");
  const code = String(form.get("teacherId") ?? "").trim().toUpperCase().slice(0, 12), phone = String(form.get("phone") ?? "").slice(0, 40);
  if (!code || !phone.trim()) return { error: "Enter your Teacher ID and mobile number." };
  const { ip, userAgent } = await requestDetails();
  const label = `${ATTEND_PREFIX}${isTeacherCode(code) ? code : "invalid"}`, since = new Date(Date.now() - ATTEND_WINDOW_MS);
  const [byIp, byTeacher] = await Promise.all([
    ip ? prisma.loginEvent.count({ where: { email: { startsWith: ATTEND_PREFIX }, success: false, ip, createdAt: { gte: since } } }) : 0,
    prisma.loginEvent.count({ where: { email: label, success: false, createdAt: { gte: since } } }),
  ]);
  if (byIp >= ATTEND_MAX_PER_IP || byTeacher >= ATTEND_MAX_PER_TEACHER) return { error: "Too many tries. Please wait 15 minutes and try again, or ask the office." };
  const key = phoneKey(phone);
  const teacher = isTeacherCode(code) && key.length >= 9
    ? await prisma.teacher.findFirst({ where: { teacherCode: { equals: code, mode: "insensitive" }, phoneKey: key }, select: { id: true, phoneKey: true, endMonth: true, user: { select: { active: true } } } })
    : null;
  const ended = Boolean(teacher) && teachingEnded(teacher?.endMonth);
  const ok = Boolean(teacher?.phoneKey) && teacher?.user?.active !== false && !ended;
  await prisma.loginEvent.create({ data: { email: label, success: ok, ip, userAgent: `teacher-attendance|${userAgent ?? ""}`.slice(0, 300) } });
  if (ended) return { error: "Your teaching period at the centre has ended, so this page is closed. Ask the office if a class still needs marking." };
  if (!ok || !teacher?.phoneKey) return { error: NOT_FOUND };
  await startAttendanceSession(teacher.id, teacher.phoneKey);
  redirect("/teacher");
}

export async function endTeacherAttendance() {
  await endAttendanceSession();
  redirect("/teacher");
}
