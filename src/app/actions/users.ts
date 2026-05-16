"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { hashPassword, requireAdmin, requirePermission } from "@/lib/auth";

export async function createUser(formData: FormData) {
  await requirePermission("user.manage");

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const role = String(formData.get("role") ?? "STAFF");

  if (!email || !name || !password) throw new Error("All fields are required.");
  if (password.length < 6) throw new Error("Password must be at least 6 characters.");
  if (!["OWNER", "STAFF"].includes(role)) throw new Error("Invalid role.");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error("A user with that email already exists.");

  await prisma.user.create({
    data: {
      email,
      name,
      password: await hashPassword(password),
      role,
    },
  });

  revalidatePath("/admin/users");
}

export async function updateUser(formData: FormData) {
  const currentUser = await requirePermission("user.manage");

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  const activeStr = formData.get("active");
  const active = activeStr === "true";
  const password = String(formData.get("password") ?? "").trim();

  if (!id || !name || !role) throw new Error("Missing required fields.");
  if (!["OWNER", "STAFF"].includes(role)) throw new Error("Invalid role.");

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) throw new Error("User not found.");

  // Prevent demoting or deactivating the last active owner
  if (target.role === "OWNER" && (role !== "OWNER" || !active)) {
    const ownerCount = await prisma.user.count({
      where: { role: "OWNER", active: true, id: { not: id } },
    });
    if (ownerCount === 0) throw new Error("Cannot remove the last active owner.");
  }

  // Prevent self-demotion
  if (currentUser.id === id && role !== "OWNER") {
    throw new Error("You cannot change your own role.");
  }

  const data: Record<string, unknown> = { name, role, active };
  if (password) {
    if (password.length < 6) throw new Error("Password must be at least 6 characters.");
    data.password = await hashPassword(password);
  }

  await prisma.user.update({ where: { id }, data });
  revalidatePath("/admin/users");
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

  // Rebuild STAFF permissions from scratch
  await prisma.rolePermission.deleteMany({ where: { role: "STAFF" } });

  const granted = allPerms.filter((p) => permissionKeys.includes(p.key));
  if (granted.length > 0) {
    await prisma.rolePermission.createMany({
      data: granted.map((p) => ({ role: "STAFF", permissionId: p.id })),
    });
  }

  revalidatePath("/admin/users");
}
