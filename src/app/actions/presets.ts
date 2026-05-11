"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { setFlash } from "@/lib/flash";

export async function createPreset(formData: FormData) {
  await requireUser();
  const description = String(formData.get("description") ?? "").trim();
  const defaultPrice = Number(formData.get("defaultPrice") ?? 0);
  const priceLabel = String(formData.get("priceLabel") ?? "").trim() || null;
  if (!description) throw new Error("Description required.");
  const max = await prisma.lineItemPreset.findFirst({ orderBy: { sortOrder: "desc" } });
  await prisma.lineItemPreset.create({
    data: {
      description,
      defaultPrice,
      priceLabel,
      sortOrder: (max?.sortOrder ?? 0) + 1,
    },
  });
  await setFlash(`Preset "${description}" added`);
  revalidatePath("/settings/presets");
}

export async function updatePreset(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const description = String(formData.get("description") ?? "").trim();
  const defaultPrice = Number(formData.get("defaultPrice") ?? 0);
  const priceLabel = String(formData.get("priceLabel") ?? "").trim() || null;
  const active = formData.get("active") === "on";
  if (!id) throw new Error("Preset id required.");
  await prisma.lineItemPreset.update({
    where: { id },
    data: { description, defaultPrice, priceLabel, active },
  });
  await setFlash("Preset updated");
  revalidatePath("/settings/presets");
}

export async function deletePreset(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Preset id required.");
  await prisma.lineItemPreset.delete({ where: { id } });
  await setFlash("Preset deleted", "info");
  revalidatePath("/settings/presets");
}
