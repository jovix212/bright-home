"use server";
import { writeAudit, auditAfterCommit, changed } from "@/lib/audit-log";
import { normaliseStaffPermissions, DEFAULT_PERMISSIONS } from "@/lib/permission-registry";
import { setFlash } from "@/lib/flash";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { passwordProblem, PASSWORD_HINT } from "@/lib/password-policy";
import { prisma } from "@/lib/db";
import { hashPassword, requireAdmin, requirePermission } from "@/lib/auth";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";
import { FEATURES } from "@/config/features";

const createUserSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email is required.")
    .email("Enter a valid email."),
  name: z.string().trim().min(1, "Name is required."),
  password: z.string().refine(v => !passwordProblem(v), PASSWORD_HINT),
  role: z.enum(["OWNER", "STAFF", "TEACHER"]),
});

const updateUserSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  role: z.enum(["OWNER", "STAFF", "TEACHER"]),
  active: z.enum(["true", "false"]).transform((v) => v === "true"),
  password: z.string().trim().transform((v) => v || null),
});

export async function createUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const actor = await requirePermission("user.manage");

  const parsed = createUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;
  if (FEATURES.teachers && d.role === "TEACHER") return actionError("Add teachers from Teachers so their teaching details and sign-in are set up together.");

  const existing = await prisma.user.findUnique({ where: { email: d.email } });
  if (existing) return actionError("A user with that email already exists.");

  const created = await prisma.user.create({
    data: {
      email: d.email,
      name: d.name,
      password: await hashPassword(d.password),
      role: d.role,
    },
  });

  await auditAfterCommit(prisma, { entity: "User", entityId: created.id, action: "CREATE", actor, summary: `Created ${d.role.toLowerCase()} account ${d.email}` });
  revalidatePath("/admin/users");
  return { status: "idle" };
}

export async function updateUser(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const currentUser = await requirePermission("user.manage");

  const id = String(formData.get("id") ?? "");
  if (!id) return actionError("Missing user id.");
  const parsed = updateUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const { name, role, active, password } = parsed.data;

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return actionError("User not found.");
  if (FEATURES.teachers && (target.role === "TEACHER" || role === "TEACHER" || await prisma.teacher.findUnique({ where: { userId: id }, select: { id: true } }))) return actionError("Manage this teacher from Teachers. Teacher roles and identities cannot be changed separately in Users.");

  // Prevent self-demotion and self-blocking: either would lock you out of this page.
  if (currentUser.id === id && role !== "OWNER") {
    return actionError("You cannot change your own role.");
  }
  if (currentUser.id === id && !active) {
    return actionError("You cannot block your own account. Ask another owner to do it.");
  }

  const data: Record<string, unknown> = { name, role, active };
  if (password) {
    if (passwordProblem(password)) {
      return {
        status: "error",
        message: "Please fix the highlighted fields.",
        fieldErrors: { password: PASSWORD_HINT },
      };
    }
    data.password = await hashPassword(password);
  }

  const LAST_OWNER = "Cannot remove the last active owner.";
  try {
    // Serializable, so two owners demoting or blocking each other at the same moment can't leave no active owner.
    await prisma.$transaction(async (tx) => {
      if (target.role === "OWNER" && (role !== "OWNER" || !active)
        && await tx.user.count({ where: { role: "OWNER", active: true, id: { not: id } } }) === 0) throw new Error(LAST_OWNER);
      await tx.user.update({ where: { id }, data });
      await writeAudit(tx, { entity: "User", entityId: id, action: "UPDATE", actor: currentUser, summary: `Updated account ${target.email}${password ? " (password reset)" : ""}`,
        changes: changed({ name: "Name", role: "Role", active: "Active" }, target, { name, role, active }) });
      // Role changes revoke old individual billing access, including a later return to TEACHER.
      if (target.role !== role) {
        await tx.userPermission.deleteMany({ where: { userId: id } });
        await tx.studentBillingAccess.deleteMany({ where: { userId: id } });
      }
    }, { isolationLevel: "Serializable" });
  } catch (error) {
    if (error instanceof Error && error.message === LAST_OWNER) return actionError(LAST_OWNER);
    if ((error as { code?: string }).code === "P2034") return actionError("Someone else changed accounts at the same moment. Reload and try again.");
    throw error;
  }
  revalidatePath("/admin/users");
  return { status: "idle" };
}

export async function deleteUser(formData: FormData) {
  const currentUser = await requirePermission("user.manage");

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing user ID.");
  if (currentUser.id === id) throw new Error("You cannot delete your own account.");

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new Error("User not found.");
  if (FEATURES.teachers && (target.role === "TEACHER" || await prisma.teacher.findUnique({ where: { userId: id }, select: { id: true } }))) throw new Error("Manage sign-in access from Teachers. Teacher records are retained for teaching and payroll history.");

  // Serializable, so two deletions at the same moment can't remove every active owner.
  await prisma.$transaction(async tx => {
    if (target.role === "OWNER" && await tx.user.count({ where: { role: "OWNER", active: true, id: { not: id } } }) === 0) throw new Error("Cannot delete the last owner.");
    await tx.user.delete({ where: { id } });
    await writeAudit(tx, { entity: "User", entityId: id, action: "DELETE", actor: currentUser, summary: `Deleted account ${target.email} (${target.role.toLowerCase()})` });
  }, { isolationLevel: "Serializable" });
  revalidatePath("/admin/users");
  revalidatePath("/", "layout");
}

export async function updateRolePermissions(formData: FormData) {
  const actor = await requireAdmin();

  const permissionKeys = normaliseStaffPermissions(formData.getAll("permissions").map(String));

  // Get all permissions
  const allPerms = await prisma.permission.findMany({
    where: { adminOnly: false, key: { in: DEFAULT_PERMISSIONS.map(p => p.key) } },
  });

  const granted = allPerms.filter((p) => permissionKeys.includes(p.key));
  // A failed insert must not leave staff without their existing permissions.
  const before = await prisma.rolePermission.findMany({ where: { role: "STAFF" }, include: { permission: true } });
  await prisma.$transaction(async (tx) => {
    const added = granted.filter(p => !before.some(b => b.permissionId === p.id)).map(p => p.label);
    const removed = before.filter(b => !granted.some(p => p.id === b.permissionId)).map(b => b.permission.label);
    if (added.length || removed.length) await writeAudit(tx, { entity: "Permissions", entityId: "STAFF", action: "UPDATE", actor, summary: "Changed staff permissions",
      changes: [...(added.length ? [{ field: "added", label: "Granted", from: null, to: added.join(", ") }] : []), ...(removed.length ? [{ field: "removed", label: "Removed", from: removed.join(", "), to: null }] : [])] });
    await tx.rolePermission.deleteMany({ where: { role: "STAFF" } });
    if (granted.length > 0) {
      await tx.rolePermission.createMany({
        data: granted.map((p) => ({ role: "STAFF", permissionId: p.id })),
      });
    }
  });

  await setFlash("Staff permissions saved");
  revalidatePath("/admin/users");
  revalidatePath("/", "layout");
}
