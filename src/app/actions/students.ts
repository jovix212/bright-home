"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { FEATURES } from "@/config/features";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

const studentSchema = z.object({
  name: z.string().trim().min(1, "Student name is required."),
  parentName: z.string().trim().min(1, "Parent name is required."),
  parentPhone: z.string().trim().min(1, "Parent phone is required."),
  parentEmail: z.string().trim().transform((v) => v || null),
  notes: z.string().trim().transform((v) => v || null),
});

export async function createStudent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("students");
  await requirePermission("student.create");
  const parsed = studentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;

  const student = await prisma.student.create({
    data: {
      name: d.name,
      parentName: d.parentName,
      parentPhone: d.parentPhone,
      parentEmail: d.parentEmail,
      notes: d.notes,
    },
  });
  await setFlash(`Student "${d.name}" added`);
  revalidatePath("/students");
  redirect(FEATURES.tuitionBilling ? `/students/${student.id}` : "/students");
}

export async function updateStudent(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("students");
  await requirePermission("student.edit");
  const id = String(formData.get("id") ?? "");
  if (!id) return actionError("Missing student id.");
  const parsed = studentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;

  await prisma.student.update({
    where: { id },
    data: {
      name: d.name,
      parentName: d.parentName,
      parentPhone: d.parentPhone,
      parentEmail: d.parentEmail,
      notes: d.notes,
    },
  });
  await setFlash("Student updated");
  revalidatePath("/students");
  redirect("/students");
}

export async function deleteStudent(formData: FormData) {
  requireFeature("students");
  await requirePermission("student.delete");
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Student id required.");
  const active = formData.get("active") === "true";
  // Only this control changes status; editing contact details preserves it.
  await prisma.student.update({ where: { id }, data: { active } });
  await setFlash(active ? "Student reactivated" : "Student marked inactive", "info");
  revalidatePath("/students");
  revalidatePath(`/students/${id}`);
  revalidatePath("/invoices/monthly");
  redirect(`/students/${id}`);
}
