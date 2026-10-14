"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, requireAdmin, requirePermission } from "@/lib/auth";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

const createUserSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email is required.")
    .email("Enter a valid email."),
  name: z.string().trim().min(1, "Name is required."),
  password: z.string().min(6, "Password must be at least 6 characters."),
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
  await requirePermission("user.manage");

  const parsed = createUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email: d.email } });
  if (existing) return actionError("A user with that email already exists.");

  await prisma.user.create({
    data: {
      email: d.email,
      name: d.name,
      password: await hashPassword(d.password),
      role: d.role,
    },
  });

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

  // Prevent demoting or deactivating the last active owner
  if (target.role === "OWNER" && (role !== "OWNER" || !active)) {
    const ownerCount = await prisma.user.count({
      where: { role: "OWNER", active: true, id: { not: id } },
    });
    if (ownerCount === 0) return actionError("Cannot remove the last active owner.");
  }

  // Prevent self-demotion
  if (currentUser.id === id && role !== "OWNER") {
    return actionError("You cannot change your own role.");
  }

  const data: Record<string, unknown> = { name, role, active };
  if (password) {
    if (password.length < 6) {
      return {
        status: "error",
        message: "Please fix the highlighted fields.",
        fieldErrors: { password: "Password must be at least 6 characters." },
      };
    }
    data.password = await hashPassword(password);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data });
    // Role changes revoke old individual billing access, including a later return to TEACHER.
    if (target.role !== role) {
      await tx.userPermission.deleteMany({ where: { userId: id } });
      await tx.studentBillingAccess.deleteMany({ where: { userId: id } });
    }
  });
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

  if (target.role === "OWNER") {
    const ownerCount = await prisma.user.count({ where: { role: "OWNER", active: true } });
    if (ownerCount <= 1) throw new Error("Cannot delete the last owner.");
  }

  await prisma.user.delete({ where: { id } });
  revalidatePath("/admin/users");
}

export async function updateRolePermissions(formData: FormData) {
  await requireAdmin();

  const permissionKeys = formData.getAll("permissions").map(String);

  // Get all permissions
  const allPerms = await prisma.permission.findMany({
    where: { adminOnly: false },
  });

  const granted = allPerms.filter((p) => permissionKeys.includes(p.key));
  // A failed insert must not leave staff without their existing permissions.
  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { role: "STAFF" } });
    if (granted.length > 0) {
      await tx.rolePermission.createMany({
        data: granted.map((p) => ({ role: "STAFF", permissionId: p.id })),
      });
    }
  });

  revalidatePath("/admin/users");
}
