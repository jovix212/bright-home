"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { setFlash } from "@/lib/flash";

export async function updateOrgSettings(formData: FormData) {
  // Bank details printed on invoices/receipts live here — owner only.
  await requireAdmin();

  const logoFile = formData.get("logo") as File | null;
  let logoUrl: string | undefined;

  if (logoFile && logoFile.size > 0) {
    const buffer = Buffer.from(await logoFile.arrayBuffer());
    const mime = logoFile.type || "image/png";
    logoUrl = `data:${mime};base64,${buffer.toString("base64")}`;
  }

  await prisma.orgSettings.update({
    where: { id: 1 },
    data: {
      name: String(formData.get("name") ?? "").trim() || undefined,
      tagline: String(formData.get("tagline") ?? "").trim() || undefined,
      phone: String(formData.get("phone") ?? "").trim() || undefined,
      email: String(formData.get("email") ?? "").trim() || undefined,
      address: String(formData.get("address") ?? "").trim() || undefined,
      bankName: String(formData.get("bankName") ?? "").trim() || undefined,
      bankAccountName: String(formData.get("bankAccountName") ?? "").trim() || undefined,
      bankAccountNumber: String(formData.get("bankAccountNumber") ?? "").trim() || undefined,
      primaryColor: String(formData.get("primaryColor") ?? "").trim() || undefined,
      ...(logoUrl ? { logoUrl } : {}),
    },
  });

  await setFlash("Organisation settings saved");
  revalidatePath("/settings/org");
  revalidatePath("/invoices");
}
