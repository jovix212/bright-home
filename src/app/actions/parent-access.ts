"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { newParentToken, PARENT_LINK_DAYS } from "@/lib/parent-access";
import type { ContextMutationState } from "@/lib/context-forms";

/** Creates a new private link for the student's family and revokes older ones. The URL is returned once. */
export async function createParentLink(_prev: ContextMutationState<{ url: string }>, form: FormData): Promise<ContextMutationState<{ url: string }>> {
  const actor = await requirePermission("parent.access.manage");
  if (actor.role === "TEACHER") return { status: "error", message: "Staff access required." };
  const studentId = String(form.get("studentId") ?? "");
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { id: true, phoneKey: true, parentName: true } });
  if (!student?.phoneKey) return { status: "error", message: "Add a valid parent mobile before creating a link." };
  const { token, hash } = newParentToken();
  await prisma.$transaction(async tx => {
    await tx.parentAccess.updateMany({ where: { phoneKey: student.phoneKey, revokedAt: null }, data: { revokedAt: new Date() } });
    const access = await tx.parentAccess.create({ data: { phoneKey: student.phoneKey, tokenHash: hash, createdById: actor.id, expiresAt: new Date(Date.now() + PARENT_LINK_DAYS * 864e5) } });
    await writeAudit(tx, { entity: "ParentAccess", entityId: access.id, studentId, action: "CREATE", summary: `Created a parent document link for ${student.parentName}'s family (older links revoked)`, actor });
  });
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  revalidatePath(`/students/${studentId}`);
  return { status: "success", result: { url: `${proto}://${host}/p/${token}` } };
}

export async function revokeParentLink(form: FormData) {
  const actor = await requirePermission("parent.access.manage");
  if (actor.role === "TEACHER") throw new Error("Staff access required.");
  const id = String(form.get("id") ?? ""), studentId = String(form.get("studentId") ?? "");
  await prisma.$transaction(async tx => {
    const access = await tx.parentAccess.update({ where: { id }, data: { revokedAt: new Date() } });
    await writeAudit(tx, { entity: "ParentAccess", entityId: access.id, studentId: studentId || null, action: "REVOKE", summary: "Revoked a parent document link", actor });
  });
  revalidatePath(`/students/${studentId}`);
}
