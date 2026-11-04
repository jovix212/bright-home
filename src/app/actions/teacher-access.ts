"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { prisma } from "@/lib/db";
import { TEACHER_BILLING_KEYS } from "@/lib/tuition-calculation";
import { type ActionState, actionError } from "@/lib/forms";

export async function saveTeacherAccess(_prev: ActionState, form: FormData): Promise<ActionState> {
  requireFeature("tuitionBilling"); const actor = await requireAdmin();
  const userId = String(form.get("userId") ?? "");
  if (!(await prisma.user.findFirst({ where: { id: userId, role: "TEACHER" } }))) return actionError("Choose a teacher account.");
  const keys = [...new Set(form.getAll("permissions").map(String))];
  if (keys.some(key => !(TEACHER_BILLING_KEYS as readonly string[]).includes(key))) return actionError("Only billing and unpaid-month permissions can be granted here.");
  if (keys.includes("invoice.misc.add") && !keys.includes("invoice.monthly.create")) return actionError("Allow invoice issuing before granting miscellaneous charges.");
  const studentIds = [...new Set(form.getAll("studentId").map(String))];
  if (studentIds.length > 1000 || await prisma.student.count({ where: { id: { in: studentIds } } }) !== studentIds.length) return actionError("Invalid student assignment.");
  const permissions = await prisma.permission.findMany({ where: { key: { in: keys } } });
  if (permissions.length !== keys.length) return actionError("Billing permissions have not been installed. Apply the tuition billing migration.");
  try { await prisma.$transaction(async tx => {
    const currentActor = await tx.user.findUnique({ where: { id: actor.id } });
    if (!currentActor?.active || currentActor.role !== "OWNER") throw new Error("Owner access is required to change invoice permissions.");
    if (!(await tx.user.findFirst({ where: { id: userId, role: "TEACHER" } }))) throw new Error("The teacher account has changed. Reload before saving.");
    await tx.userPermission.deleteMany({ where: { userId } });
    await tx.studentBillingAccess.deleteMany({ where: { userId } });
    if (permissions.length) await tx.userPermission.createMany({ data: permissions.map(p => ({ userId, permissionId: p.id })) });
    if (studentIds.length) await tx.studentBillingAccess.createMany({ data: studentIds.map(studentId => ({ userId, studentId })) });
  }, { isolationLevel: "Serializable" }); } catch (error) { return actionError(error instanceof Error ? error.message : "Unable to save invoice permissions. Reload and try again."); }
  revalidatePath("/teachers", "layout"); revalidatePath("/admin/users"); revalidatePath("/", "layout"); return { status: "idle" };
}
