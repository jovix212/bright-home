"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requirePermission, requireUser } from "@/lib/auth";
import { setFlash } from "@/lib/flash";

export async function createExpense(formData: FormData) {
  const user = await requirePermission("expense.create");

  const dateStr = String(formData.get("date") ?? "");
  const category = String(formData.get("category") ?? "").trim();
  const vendor = String(formData.get("vendor") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const amount = parseFloat(String(formData.get("amount") ?? "0"));
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const receiptUrl = String(formData.get("receiptUrl") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const isOneTime = formData.get("isOneTime") === "true";

  if (!dateStr || !category || !vendor || isNaN(amount)) {
    throw new Error("Date, category, vendor, and amount are required.");
  }

  const expense = await prisma.expense.create({
    data: {
      date: new Date(dateStr),
      category,
      vendor,
      description,
      amount,
      paymentMethod,
      receiptUrl,
      notes,
      isOneTime,
      createdById: user.id,
      updatedById: user.id,
    },
  });

  await setFlash("Expense recorded.");
  redirect(`/expenses/${expense.id}`);
}

export async function updateExpense(formData: FormData) {
  const user = await requirePermission("expense.edit");

  const id = String(formData.get("id") ?? "");
  const dateStr = String(formData.get("date") ?? "");
  const category = String(formData.get("category") ?? "").trim();
  const vendor = String(formData.get("vendor") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim() || null;
  const amount = parseFloat(String(formData.get("amount") ?? "0"));
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const receiptUrl = String(formData.get("receiptUrl") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const isOneTime = formData.get("isOneTime") === "true";

  if (!id || !dateStr || !category || !vendor || isNaN(amount)) {
    throw new Error("All required fields must be filled.");
  }

  await prisma.expense.update({
    where: { id },
    data: {
      date: new Date(dateStr),
      category,
      vendor,
      description,
      amount,
      paymentMethod,
      receiptUrl,
      notes,
      isOneTime,
      updatedById: user.id,
    },
  });

  await setFlash("Expense updated.");
  redirect(`/expenses/${id}`);
}

export async function deleteExpense(formData: FormData) {
  await requirePermission("expense.delete");

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing expense ID.");

  await prisma.expense.delete({ where: { id } });
  await setFlash("Expense deleted.");
  redirect("/expenses");
}

export async function createExpenseCategory(formData: FormData) {
  await requirePermission("preset.manage");

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Category name is required.");

  const last = await prisma.expenseCategory.findFirst({ orderBy: { sortOrder: "desc" } });
  await prisma.expenseCategory.create({
    data: { name, sortOrder: (last?.sortOrder ?? 0) + 1 },
  });

  revalidatePath("/settings/expense-categories");
}

export async function updateExpenseCategory(formData: FormData) {
  await requirePermission("preset.manage");

  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const activeStr = formData.get("active");
  const active = activeStr !== null ? activeStr === "true" : undefined;

  if (!id) throw new Error("Missing category ID.");

  const data: Record<string, unknown> = {};
  if (name) data.name = name;
  if (active !== undefined) data.active = active;

  await prisma.expenseCategory.update({ where: { id }, data });
  revalidatePath("/settings/expense-categories");
}

export async function deleteExpenseCategory(formData: FormData) {
  await requirePermission("preset.manage");

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing category ID.");

  await prisma.expenseCategory.delete({ where: { id } });
  revalidatePath("/settings/expense-categories");
}
