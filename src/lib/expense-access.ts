import { notFound } from "next/navigation";
import { requirePermission, requireUser } from "./auth";
import { requireFeature } from "@/config/feature-guards";
import { safeReturnLocation } from "./return-location";
import type { ExpenseData } from "@/app/(app)/expenses/ExpenseForm";

/** Preserve Staff viewing and existing mutation grants; centre expenses are not teacher self-service. */
export async function requireExpenseAccess(permission?: "expense.create" | "expense.edit" | "expense.delete") {
  requireFeature("expenses");
  const user = permission ? await requirePermission(permission) : await requireUser();
  if (user.role === "TEACHER") notFound();
  return user;
}

export function expenseListReturn(value: unknown): string {
  const safe = safeReturnLocation(value);
  return safe?.split("?")[0] === "/expenses" ? safe : "/expenses";
}

export function expenseDetailLocation(id: string, returnTo: unknown) {
  const base = `/expenses/${encodeURIComponent(id)}`;
  return returnTo ? `${base}?returnTo=${encodeURIComponent(expenseListReturn(returnTo))}` : base;
}

export function expenseEditorData(expense: ExpenseData): ExpenseData {
  const { id, date, category, vendor, description, amount, paymentMethod, receiptUrl, notes, isOneTime } = expense;
  return { id, date, category, vendor, description, amount, paymentMethod, receiptUrl, notes, isOneTime };
}
