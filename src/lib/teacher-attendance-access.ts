import { cookies } from "next/headers";
import crypto from "node:crypto";
import { prisma } from "./db";
import { currentMonth } from "./teacher-calculation";

/**
 * Attendance-only sign-in for teachers: Teacher ID + mobile number, no password.
 *
 * It is deliberately separate from the normal session (`bh_session`). The cookie below is read
 * only by the attendance actor and the /teacher pages, so it can never open pay, students,
 * billing or any other page: those all require a full sign-in with a password.
 */
export const ATTEND_COOKIE = "bh_attend";
export const ATTEND_HOURS = 12;
export const ATTEND_WINDOW_MS = 15 * 60_000;
export const ATTEND_MAX_PER_IP = 10;
export const ATTEND_MAX_PER_TEACHER = 5;
export { ATTEND_PREFIX } from "./teacher-code";

function sign(payload: string, phoneKey: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  // The mobile number is part of the signature, so changing or removing it ends every open page.
  return crypto.createHmac("sha256", secret).update(`attend.${payload}.${phoneKey}`).digest("hex");
}

export function makeAttendToken(teacherId: string, phoneKey: string, now = Date.now()) {
  const payload = `${teacherId}.${now + ATTEND_HOURS * 3_600_000}`;
  return `${payload}.${sign(payload, phoneKey)}`;
}

/** The teacher id inside a token, or null when it is malformed or expired. The signature is checked by the caller. */
export function readAttendToken(token: string, now = Date.now()) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [teacherId, expires, signature] = parts;
  const until = Number(expires);
  if (!teacherId || !/^[0-9a-f]{64}$/.test(signature) || !Number.isSafeInteger(until) || until < now) return null;
  return { teacherId, expires, signature };
}

export function attendTokenMatches(token: { teacherId: string; expires: string; signature: string }, phoneKey: string) {
  const expected = Buffer.from(sign(`${token.teacherId}.${token.expires}`, phoneKey), "hex");
  const given = Buffer.from(token.signature, "hex");
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

export async function startAttendanceSession(teacherId: string, phoneKey: string) {
  (await cookies()).set(ATTEND_COOKIE, makeAttendToken(teacherId, phoneKey), {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: ATTEND_HOURS * 3600, secure: process.env.NODE_ENV === "production",
  });
}

export async function endAttendanceSession() {
  (await cookies()).delete(ATTEND_COOKIE);
}

/** True once the teacher's first inactive month has arrived. Office staff still record any class they missed. */
export function teachingEnded(endMonth: string | null | undefined, month = currentMonth()) {
  return Boolean(endMonth) && month >= endMonth!;
}

/** The teacher behind a valid attendance-only cookie, or null. */
export async function attendanceOnlyTeacher() {
  const raw = (await cookies()).get(ATTEND_COOKIE)?.value;
  const token = raw ? readAttendToken(raw) : null;
  if (!token) return null;
  const teacher = await prisma.teacher.findUnique({ where: { id: token.teacherId }, select: { id: true, name: true, teacherCode: true, phoneKey: true, userId: true, endMonth: true, user: { select: { active: true } } } });
  if (!teacher?.phoneKey || !attendTokenMatches(token, teacher.phoneKey)) return null;
  if (teachingEnded(teacher.endMonth)) return null;
  // Blocking a teacher's sign-in blocks this page too.
  if (teacher.user && !teacher.user.active) return null;
  return { id: teacher.id, name: teacher.name, teacherCode: teacher.teacherCode, userId: teacher.userId };
}
