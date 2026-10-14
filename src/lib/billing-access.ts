import { notFound } from "next/navigation";
import { requireUser, hasPermission } from "./auth";
import { prisma } from "./db";
import { FEATURES } from "@/config/features";

export type BillingActor = { id: string; role: string };

export async function studentBillingScope(user: BillingActor) {
  if (user.role !== "TEACHER") return {};
  if (!FEATURES.tuitionBilling || !(await hasPermission(user, "invoice.monthly.create"))) notFound();
  return { billingTeachers: { some: { userId: user.id } } };
}

export async function requireStudentBillingAccess(studentId: string, actor?: BillingActor) {
  const user = actor ?? await requireUser();
  const scope = await studentBillingScope(user);
  if (!(await prisma.student.findFirst({ where: { id: studentId, ...scope }, select: { id: true } }))) notFound();
  return user;
}

export async function denyTeacher() {
  if ((await requireUser()).role === "TEACHER") notFound();
}
