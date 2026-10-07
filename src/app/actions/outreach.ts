"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { setFlash } from "@/lib/flash";
import { isValidDateInput, parseDateRange } from "@/lib/date-range";
import { OUTREACH_STATUSES, type OutreachStatus } from "@/lib/outreach";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

const outreachSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required."),
  contactName: z.string().trim().transform((value) => value || null),
  phone: z.string().trim().transform((value) => value || null),
  email: z.string().trim().transform((value) => value || null),
  website: z.string().trim().transform((value) => value || null),
  sector: z.string().trim().min(1, "Select a sector."),
  source: z.string().trim().min(1, "Select a source."),
  status: z.enum(OUTREACH_STATUSES),
  remarks: z.string().trim().transform((value) => value || null),
  date: z.string().trim().refine(isValidDateInput, "Enter a valid date."),
});

function outreachDate(value: string): Date {
  return parseDateRange(value, value)?.gte ?? new Date(value);
}

export async function createOutreach(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("outreach");
  const user = await requirePermission("outreach.create");
  const parsed = outreachSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const data = parsed.data;

  const record = await prisma.outreach.create({
    data: {
      businessName: data.businessName,
      contactName: data.contactName,
      phone: data.phone,
      email: data.email,
      website: data.website,
      sector: data.sector,
      source: data.source,
      status: data.status,
      remarks: data.remarks,
      date: outreachDate(data.date),
      contactedById: user.id,
      createdById: user.id,
      updatedById: user.id,
    },
  });

  await setFlash(`Outreach added: ${data.businessName}`);
  revalidatePath("/outreach");
  revalidatePath("/");
  redirect(`/outreach/${record.id}`);
}

export async function updateOutreach(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("outreach");
  const user = await requirePermission("outreach.edit");
  const id = String(formData.get("id") ?? "");
  if (!id) return actionError("Missing outreach record ID.");

  const parsed = outreachSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const data = parsed.data;

  const existing = await prisma.outreach.findUniqueOrThrow({
    where: { id },
    select: { status: true },
  });

  await prisma.$transaction(async (tx) => {
    const result = await tx.outreach.updateMany({
      where: { id, status: existing.status },
      data: {
        businessName: data.businessName,
        contactName: data.contactName,
        phone: data.phone,
        email: data.email,
        website: data.website,
        sector: data.sector,
        source: data.source,
        status: data.status,
        remarks: data.remarks,
        date: outreachDate(data.date),
        updatedById: user.id,
      },
    });

    if (result.count !== 1) throw new Error("Outreach status changed. Reload and try again.");

    if (existing.status !== data.status) {
      await tx.outreachAuditLog.create({
        data: {
          outreachId: id,
          oldStatus: existing.status,
          newStatus: data.status,
          changedById: user.id,
        },
      });
    }
  });

  await setFlash("Outreach updated.");
  revalidatePath("/outreach");
  revalidatePath(`/outreach/${id}`);
  revalidatePath("/");
  redirect(`/outreach/${id}`);
}

export async function updateOutreachStatus(
  id: string,
  status: string,
): Promise<{ ok: boolean; error?: string }> {
  requireFeature("outreach");
  const user = await requirePermission("outreach.edit");
  if (!id) return { ok: false, error: "Missing outreach record ID." };
  if (!OUTREACH_STATUSES.includes(status as OutreachStatus)) {
    return { ok: false, error: "Invalid status." };
  }

  const existing = await prisma.outreach.findUnique({
    where: { id },
    select: { status: true },
  });
  if (!existing) return { ok: false, error: "Record not found." };
  if (existing.status === status) return { ok: true };

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.outreach.updateMany({
      where: { id, status: existing.status },
      data: { status, updatedById: user.id },
    });
    if (result.count !== 1) return false;
    await tx.outreachAuditLog.create({
      data: {
        outreachId: id,
        oldStatus: existing.status,
        newStatus: status,
        changedById: user.id,
      },
    });
    return true;
  });
  if (!updated) return { ok: false, error: "Outreach status changed. Reload and try again." };

  revalidatePath("/outreach");
  revalidatePath(`/outreach/${id}`);
  revalidatePath("/");
  return { ok: true };
}

export async function deleteOutreach(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("outreach");
  await requirePermission("outreach.delete");
  const id = String(formData.get("id") ?? "");
  if (!id) return actionError("Missing outreach record ID.");

  await prisma.outreach.delete({ where: { id } });
  await setFlash("Outreach deleted.", "info");
  revalidatePath("/outreach");
  revalidatePath("/");
  redirect("/outreach");
}

export async function createOutreachSector(formData: FormData) {
  requireFeature("outreach");
  await requirePermission("outreach.edit");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Sector name is required.");
  const last = await prisma.outreachSector.findFirst({ orderBy: { sortOrder: "desc" } });
  await prisma.outreachSector.create({
    data: { name, sortOrder: (last?.sortOrder ?? 0) + 1 },
  });
  await setFlash(`Sector “${name}” added.`);
  revalidatePath("/settings/outreach-lists");
}

export async function updateOutreachSector(formData: FormData) {
  requireFeature("outreach");
  await requirePermission("outreach.edit");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const active = formData.get("active") === "true";
  if (!id || !name) throw new Error("Sector ID and name are required.");
  await prisma.outreachSector.update({ where: { id }, data: { name, active } });
  await setFlash("Sector updated.");
  revalidatePath("/settings/outreach-lists");
}

export async function deleteOutreachSector(formData: FormData) {
  requireFeature("outreach");
  await requirePermission("outreach.edit");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Sector ID is required.");
  await prisma.outreachSector.delete({ where: { id } });
  await setFlash("Sector deleted.", "info");
  revalidatePath("/settings/outreach-lists");
}

export async function createOutreachContactMethod(formData: FormData) {
  requireFeature("outreach");
  await requirePermission("outreach.edit");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Contact method name is required.");
  const last = await prisma.outreachContactMethod.findFirst({ orderBy: { sortOrder: "desc" } });
  await prisma.outreachContactMethod.create({
    data: { name, sortOrder: (last?.sortOrder ?? 0) + 1 },
  });
  await setFlash(`Contact method “${name}” added.`);
  revalidatePath("/settings/outreach-lists");
}

export async function updateOutreachContactMethod(formData: FormData) {
  requireFeature("outreach");
  await requirePermission("outreach.edit");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const active = formData.get("active") === "true";
  if (!id || !name) throw new Error("Contact method ID and name are required.");
  await prisma.outreachContactMethod.update({ where: { id }, data: { name, active } });
  await setFlash("Contact method updated.");
  revalidatePath("/settings/outreach-lists");
}

export async function deleteOutreachContactMethod(formData: FormData) {
  requireFeature("outreach");
  await requirePermission("outreach.edit");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Contact method ID is required.");
  await prisma.outreachContactMethod.delete({ where: { id } });
  await setFlash("Contact method deleted.", "info");
  revalidatePath("/settings/outreach-lists");
}
