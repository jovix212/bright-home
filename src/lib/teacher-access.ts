import { notFound } from "next/navigation";
import { requireUser, hasPermission } from "./auth";
import { prisma } from "./db";
import { requireFeature } from "@/config/feature-guards";
export async function teacherViewer(id?: string) {
  requireFeature("teachers");
  const user = await requireUser();
  if (user.role === "TEACHER") {
    const profile = await prisma.teacher.findUnique({ where: { userId: user.id } });
    if (!profile || (id && profile.id !== id)) notFound();
    return { user, ownId: profile.id, canManage: false, canAssign: false, canRules: false, canStatements: false, canCollections: false };
  }
  if (!(await hasPermission(user, "teacher.view"))) notFound();
  return { user, ownId: null, canManage: await hasPermission(user, "teacher.manage"), canAssign: await hasPermission(user, "teacher.assign"), canRules: await hasPermission(user, "teacher.rules.manage"), canStatements: await hasPermission(user, "teacher.statement.manage"), canCollections: await hasPermission(user, "teacher.collection.manage") };
}
