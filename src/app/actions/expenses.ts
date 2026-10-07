"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { isValidDateInput } from "@/lib/date-range";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";

const expenseSchema = z.object({
  date: z.string().refine(isValidDateInput, "Enter a valid date."),
  category: z.string().trim().min(1, "Select a category."),
  vendor: z.string().trim().min(1, "Vendor is required."),
  description: z.string().trim().transform((v) => v || null),
  amount: z.coerce.number().positive("Enter a valid amount."),
  paymentMethod: z.string().trim().transform((v) => v || null),
  receiptUrl: z.string().trim().transform((v) => v || null),
  notes: z.string().trim().transform((v) => v || null),
});

export async function createExpense(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("expenses");
  const user = await requirePermission("expense.create");

  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;
  const isOneTime = formData.get("isOneTime") === "true";

  const expense = await prisma.expense.create({
    data: {
      date: new Date(d.date),
      category: d.category,
      vendor: d.vendor,
      description: d.description,
      amount: d.amount,
      paymentMethod: d.paymentMethod,
      receiptUrl: d.receiptUrl,
      notes: d.notes,
      isOneTime,
      createdById: user.id,
      updatedById: user.id,
    },
  });

  await setFlash("Expense recorded.");
  redirect(`/expenses/${expense.id}`);
}

export async function updateExpense(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  requireFeature("expenses");
  const user = await requirePermission("expense.edit");

  const id = String(formData.get("id") ?? "");
  if (!id) return actionError("Missing expense id.");
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return toFieldErrors(parsed.error);
  const d = parsed.data;
  const isOneTime = formData.get("isOneTime") === "true";

  await prisma.expense.update({
    where: { id },
    data: {
      date: new Date(d.date),
      category: d.category,
      vendor: d.vendor,
      description: d.description,
      amount: d.amount,
      paymentMethod: d.paymentMethod,
      receiptUrl: d.receiptUrl,
      notes: d.notes,
      isOneTime,
      updatedById: user.id,
    },
  });

  await setFlash("Expense updated.");
  redirect(`/expenses/${id}`);
}

export async function deleteExpense(formData: FormData) {
  requireFeature("expenses");
  await requirePermission("expense.delete");

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing expense ID.");

  await prisma.expense.delete({ where: { id } });
  await setFlash("Expense deleted.");
  redirect("/expenses");
}

export async function createExpenseCategory(formData: FormData) {
  requireFeature("expenses");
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
  requireFeature("expenses");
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
  requireFeature("expenses");
  await requirePermission("preset.manage");

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing category ID.");

  await prisma.expenseCategory.delete({ where: { id } });
  revalidatePath("/settings/expense-categories");
}
