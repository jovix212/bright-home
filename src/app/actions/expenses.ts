"use server";

import { auditAfterCommit, auditMoney, changed } from "@/lib/audit-log";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { postExpense } from "@/lib/accounting";
import { requirePermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { isValidDateInput } from "@/lib/date-range";
import { setFlash } from "@/lib/flash";
import { ActionState, actionError, toFieldErrors } from "@/lib/forms";
import type { ContextMutationState } from "@/lib/context-forms";
import { expenseDetailLocation, requireExpenseAccess } from "@/lib/expense-access";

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

async function saveExpense(formData: FormData, updating: boolean): Promise<ContextMutationState<{ expenseId: string }>> {
  const user = await requireExpenseAccess(updating ? "expense.edit" : "expense.create");
  const id = updating ? String(formData.get("id") ?? "") : "";
  if (updating && !id) return actionError("Missing expense id.");
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const state = toFieldErrors(parsed.error);
    return state.status === "error" ? state : { status: "error", message: "Check the expense fields." };
  }
  const d = parsed.data;
  const isOneTime = formData.get("isOneTime") === "true";
  const data = { date: new Date(d.date), category: d.category, vendor: d.vendor,
    description: d.description, amount: d.amount, paymentMethod: d.paymentMethod,
    receiptUrl: d.receiptUrl, notes: d.notes, isOneTime, updatedById: user.id };
  let expense: { id: string };
  const before = updating ? await prisma.expense.findUnique({ where: { id } }) : null;
  try {
    // The ledger entry commits with the expense, or neither does.
    expense = await prisma.$transaction(async tx => {
      const saved = updating
        ? await tx.expense.update({ where: { id }, data, select: { id: true } })
        : await tx.expense.create({ data: { ...data, createdById: user.id }, select: { id: true } });
      await postExpense(tx, saved.id);
      return saved;
    });
  } catch {
    // No automatic retry: a failed response does not prove that a write did not commit.
    return { status: "error", message: "The save could not be confirmed. Check Expenses before trying again." };
  }
  await auditAfterCommit(prisma, { entity: "Expense", entityId: expense.id, action: updating ? "UPDATE" : "CREATE", actor: user,
    summary: `${updating ? "Updated" : "Recorded"} expense: ${d.category} ${auditMoney(d.amount)}${d.vendor ? ` · ${d.vendor}` : ""}`,
    changes: updating ? changed({ date: "Date", category: "Category", vendor: "Vendor", description: "Description", amount: "Amount", paymentMethod: "Payment method", notes: "Notes" }, before, data, { amount: v => auditMoney(Number(v)) }) : [] }).catch(() => undefined);
  revalidatePath("/expenses");
  revalidatePath(`/expenses/${expense.id}`);
  return { status: "success", result: { expenseId: expense.id } };
}

export async function createExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await saveExpense(formData, false);
  if (state.status !== "success") return state.status === "error" ? state : actionError("Check the expense fields.");
  await setFlash("Expense recorded.");
  redirect(expenseDetailLocation(state.result.expenseId, formData.get("returnTo")));
}

export async function updateExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const state = await saveExpense(formData, true);
  if (state.status !== "success") return state.status === "error" ? state : actionError("Check the expense fields.");
  await setFlash("Expense updated.");
  redirect(expenseDetailLocation(state.result.expenseId, formData.get("returnTo")));
}

export async function createExpenseInContext(_prev: ContextMutationState<{ expenseId: string }>, formData: FormData) {
  return saveExpense(formData, false);
}

export async function updateExpenseInContext(_prev: ContextMutationState<{ expenseId: string }>, formData: FormData) {
  return saveExpense(formData, true);
}

export async function deleteExpense(formData: FormData) {
  const actor = await requireExpenseAccess("expense.delete");

  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("Missing expense ID.");

  const removed = await prisma.$transaction(async tx => {
    const gone = await tx.expense.delete({ where: { id } });
    await postExpense(tx, id); // removes its ledger entry
    return gone;
  });
  await auditAfterCommit(prisma, { entity: "Expense", entityId: id, action: "DELETE", actor, summary: `Deleted expense: ${removed.category} ${auditMoney(removed.amount)} dated ${removed.date.toISOString().slice(0, 10)}` });
  await setFlash("Expense deleted.");
  redirect("/expenses");
}

export async function createExpenseCategory(formData: FormData) {
  requireFeature("expenses");
  await requirePermission("preset.manage");

  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) { await setFlash("Type a category name.", "error"); return; }
  // One category per name: a second "Rent" would split the expense list and the books.
  const existing = await prisma.expenseCategory.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (existing) {
    if (!existing.active) await prisma.expenseCategory.update({ where: { id: existing.id }, data: { active: true } });
    await setFlash(existing.active ? `“${existing.name}” is already a category.` : `“${existing.name}” was switched off; it is switched on again.`, "info");
    revalidatePath("/settings/expense-categories");
    return;
  }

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
  if (name) {
    const clash = await prisma.expenseCategory.findFirst({ where: { id: { not: id }, name: { equals: name, mode: "insensitive" } }, select: { name: true } });
    if (clash) { await setFlash(`“${clash.name}” is already a category. Choose another name.`, "error"); revalidatePath("/settings/expense-categories"); return; }
    data.name = name.slice(0, 80);
  }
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
