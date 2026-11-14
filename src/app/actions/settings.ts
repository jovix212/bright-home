"use server";

import { auditAfterCommit, changed } from "@/lib/audit-log";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { setFlash } from "@/lib/flash";

import { actionError, type ActionState } from "@/lib/forms";
import { logoProblem } from "@/lib/logo";

export async function updateOrgSettings(_prev: ActionState, formData: FormData): Promise<ActionState> {
  // Bank details printed on invoices/receipts live here — owner only.
  const actor = await requireAdmin();

  const logoFile = formData.get("logo") as File | null;
  let logoUrl: string | undefined;

  if (logoFile && logoFile.size > 0) {
    const problem = logoProblem(logoFile);
    if (problem) return actionError(problem);
    const buffer = Buffer.from(await logoFile.arrayBuffer());
    logoUrl = `data:${logoFile.type};base64,${buffer.toString("base64")}`;
  }

  const primaryColor = String(formData.get("primaryColor") ?? "").trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(primaryColor)) return actionError("Enter a valid six-digit brand colour.");
  const attentionDays = Number(formData.get("attentionDays"));
  if (!Number.isInteger(attentionDays) || attentionDays < 1 || attentionDays > 90) return actionError("Attention window must be between 1 and 90 days.");

  const idleLogoutMinutes = Number(formData.get("idleLogoutMinutes") ?? 30);
  if (!Number.isInteger(idleLogoutMinutes) || idleLogoutMinutes < 0 || idleLogoutMinutes > 480) return actionError("Inactivity sign-out must be 0–480 minutes.");

  const before = await prisma.orgSettings.findUnique({ where: { id: 1 } });
  await prisma.orgSettings.update({
    where: { id: 1 },
    data: {
      name: String(formData.get("name") ?? "").trim(),
      tagline: String(formData.get("tagline") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
      address: String(formData.get("address") ?? "").trim(),
      appName: String(formData.get("appName") ?? "").trim(),
      appInitials: String(formData.get("appInitials") ?? "").trim().slice(0, 2),
      bankName: String(formData.get("bankName") ?? "").trim(),
      bankAccountName: String(formData.get("bankAccountName") ?? "").trim(),
      bankAccountNumber: String(formData.get("bankAccountNumber") ?? "").trim(),
      primaryColor,
      attentionDays,
      idleLogoutMinutes,
      parentPortalEnabled: formData.get("parentPortalEnabled") === "on",
      registrationEnabled: formData.get("registrationEnabled") === "on",
      ...(logoUrl ? { logoUrl } : {}),
    },
  });

  const after = await prisma.orgSettings.findUnique({ where: { id: 1 } });
  if (after) await auditAfterCommit(prisma, { entity: "Settings", entityId: "org", action: "UPDATE", actor, summary: "Updated organisation settings",
    changes: changed({ name: "Business name", phone: "Phone", email: "Email", address: "Address", bankName: "Bank", bankAccountName: "Account name", bankAccountNumber: "Account number", appName: "App name", primaryColor: "Brand colour", attentionDays: "Attention window", idleLogoutMinutes: "Inactivity sign-out (min)", parentPortalEnabled: "Parents view documents online", registrationEnabled: "Parents register online" }, before, after) });
  await setFlash("Organisation settings saved");
  // Branding is read by the app layout, not just the settings page.
  revalidatePath("/", "layout");
  return { status: "idle" };
}
