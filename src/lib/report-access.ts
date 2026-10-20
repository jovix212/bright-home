import { getCurrentUser, hasPermission } from "./auth";
import { prisma } from "./db";
import type { ReportInput } from "./tuition-reports";
import { FEATURES } from "@/config/features";
export async function reportAccess(input: ReportInput, exporting = false): Promise<401 | 403 | 404 | null> {
  if (input.kind === "teacher" ? !FEATURES.teachers : !FEATURES.reports) return 404;
  const user = await getCurrentUser(); if (!user) return 401;
  if (user.role === "TEACHER") {
    if (input.kind !== "teacher" || !input.teacherId) return 403;
    return await prisma.teacher.findFirst({ where: { id: input.teacherId, userId: user.id } }) ? null : 403;
  }
  const key = input.kind === "teacher" ? "teacher.view" : "report.view";
  if (!(await hasPermission(user, key)) || (exporting && !(await hasPermission(user, "data.export")))) return 403;
  return null;
}
