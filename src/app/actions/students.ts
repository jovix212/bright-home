"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { setFlash } from "@/lib/flash";

export async function createStudent(formData: FormData) {
  await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const parentName = String(formData.get("parentName") ?? "").trim();
  const parentPhone = String(formData.get("parentPhone") ?? "").trim();
  const parentEmail = String(formData.get("parentEmail") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  if (!name || !parentName || !parentPhone) {
    throw new Error("Name, parent name, and parent phone are required.");
  }
  await prisma.student.create({
    data: { name, parentName, parentPhone, parentEmail, notes },
  });
  await setFlash(`Student "${name}" added`);
  revalidatePath("/students");
  redirect("/students");
}

export async function updateStudent(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const parentName = String(formData.get("parentName") ?? "").trim();
  const parentPhone = String(formData.get("parentPhone") ?? "").trim();
  const parentEmail = String(formData.get("parentEmail") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const active = formData.get("active") === "on";
  if (!id) throw new Error("Student id required.");
  await prisma.student.update({
    where: { id },
    data: { name, parentName, parentPhone, parentEmail, notes, active },
  });
  await setFlash("Student updated");
  revalidatePath("/students");
  redirect("/students");
}

export async function deleteStudent(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Student id required.");
  // Soft delete (mark inactive) — invoices reference students, so we keep history.
  await prisma.student.update({ where: { id }, data: { active: false } });
  await setFlash("Student marked inactive", "info");
  revalidatePath("/students");
}
