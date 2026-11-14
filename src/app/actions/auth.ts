"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { createSession, destroySession, verifyPassword, getCurrentUser } from "@/lib/auth";
import { ActionState, actionError } from "@/lib/forms";
import { requestDetails } from "@/lib/audit";
import { isTeacherCode } from "@/lib/teacher-code";
import { FEATURES } from "@/config/features";

const LOCK_WINDOW_MS = 15 * 60_000;
const MAX_FAILURES = 5;

export async function login(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const typed = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 200);
  const password = String(formData.get("password") ?? "");
  // A teacher may type their Teacher ID (e.g. T003) instead of an email address. It resolves to
  // that teacher's own account, so the lock-out and sign-in history are shared with the email.
  let email = typed;
  if (FEATURES.teachers && isTeacherCode(typed)) {
    const teacher = await prisma.teacher.findFirst({ where: { teacherCode: { equals: typed, mode: "insensitive" } }, select: { user: { select: { email: true } } } });
    if (teacher?.user) email = teacher.user.email;
  }
  const client = await requestDetails();
  const since = new Date(Date.now() - LOCK_WINDOW_MS);
  const lastSuccess = await prisma.loginEvent.findFirst({ where: { email, success: true }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  const failures = await prisma.loginEvent.count({ where: { email, success: false, createdAt: { gte: lastSuccess && lastSuccess.createdAt > since ? lastSuccess.createdAt : since } } });
  if (failures >= MAX_FAILURES) {
    await prisma.loginEvent.create({ data: { email, success: false, ...client } });
    return actionError("Too many unsuccessful attempts. Wait 15 minutes, or ask the administrator to check your account.");
  }
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !verifyPassword(password, user.password)) {
    await prisma.loginEvent.create({ data: { email, userId: user?.id ?? null, success: false, ...client } });
    return actionError("Invalid sign-in details. Check your email or Teacher ID and your password.");
  }
  await prisma.loginEvent.create({ data: { email, userId: user.id, success: true, ...client } });
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  const user = await getCurrentUser();
  // "sign-out|" marks the row; the browser string after it is kept so the device shows.
  if (user) {
    const client = await requestDetails();
    await prisma.loginEvent.create({ data: { email: user.email, userId: user.id, success: true, ip: client.ip, userAgent: `sign-out|${client.userAgent ?? ""}`.slice(0, 300) } }).catch(() => undefined);
  }
  await destroySession();
  redirect("/login");
}
