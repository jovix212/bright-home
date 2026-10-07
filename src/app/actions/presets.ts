"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

const presetSchema = z.object({
  description: z.string().trim().min(1, "Description is required."),
  defaultPrice: z.coerce.number().nonnegative("Price must be non-negative."),
  priceLabel: z.string().trim().transform((v) => v || null),
});

const updatePresetSchema = presetSchema.extend({
  id: z.string().min(1, "Preset id required."),
  // Unchecked checkboxes are omitted from the form data entirely.
  active: z.string().optional().transform((v) => v === "on"),
});

export async function createPreset(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("invoicing");
  await requirePermission("preset.manage");
  const parsed = presetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;

  const max = await prisma.lineItemPreset.findFirst({ orderBy: { sortOrder: "desc" } });
  await prisma.lineItemPreset.create({
    data: {
      description: d.description,
      defaultPrice: d.defaultPrice,
      priceLabel: d.priceLabel,
      sortOrder: (max?.sortOrder ?? 0) + 1,
    },
  });

  await setFlash(`Preset "${d.description}" added`);
  revalidatePath("/settings/presets");
  redirect("/settings/presets");
}

export async function updatePreset(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("invoicing");
  await requirePermission("preset.manage");
  const parsed = updatePresetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;

  const preset = await prisma.lineItemPreset.findUnique({ where: { id: d.id } });
  if (!preset) return actionError("Preset not found.");

  await prisma.lineItemPreset.update({
    where: { id: d.id },
    data: {
      description: d.description,
      defaultPrice: d.defaultPrice,
      priceLabel: d.priceLabel,
      active: d.active,
    },
  });

  await setFlash("Preset updated");
  revalidatePath("/settings/presets");
  redirect("/settings/presets");
}

export async function deletePreset(formData: FormData) {
  requireFeature("invoicing");
  await requirePermission("preset.manage");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Preset id required.");
  await prisma.lineItemPreset.delete({ where: { id } });
  await setFlash("Preset deleted", "info");
  revalidatePath("/settings/presets");
}
