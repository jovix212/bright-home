"use client";

import { useState } from "react";
import { ExpenseForm } from "../ExpenseForm";
import { updateExpense, deleteExpense } from "@/app/actions/expenses";

type Expense = {
  id: string;
  date: Date;
  category: string;
  vendor: string;
  description: string | null;
  amount: number;
  paymentMethod: string | null;
  receiptUrl: string | null;
  notes: string | null;
  isOneTime: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type Category = { id: string; name: string };

function formatCurrency(amount: number) {
  return `RM ${amount.toFixed(2)}`;
}

function formatDate(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", { day: "2-digit", month: "long", year: "numeric" });
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-[var(--muted)] mb-0.5">{label}</p>
      <p className="text-sm text-[var(--foreground)]">{value ?? "—"}</p>
    </div>
  );
}

export function ExpenseDetailClient({
  expense,
  categories,
  canEdit,
  canDelete,
  creatorName,
  updaterName,
}: {
  expense: Expense;
  categories: Category[];
  canEdit: boolean;
  canDelete: boolean;
  creatorName?: string;
  updaterName?: string;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="space-y-6">
      {!editing ? (
        <>
          {/* View mode */}
          <div className="rounded-lg ring-1 ring-[var(--border)] bg-[var(--surface)] p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[var(--foreground)]">{expense.vendor}</h2>
                <p className="text-sm text-[var(--muted)] mt-0.5">{formatDate(expense.date)}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-[var(--foreground)]">{formatCurrency(expense.amount)}</p>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand-dark)] font-medium">
                  {expense.category}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-[var(--border)]">
              <Field label="Description" value={expense.description} />
              <Field label="Payment Method" value={expense.paymentMethod} />
              <Field label="Type" value={expense.isOneTime ? "One-time" : "Recurring"} />
              {expense.receiptUrl && (
                <div>
                  <p className="text-xs text-[var(--muted)] mb-0.5">Receipt</p>
                  <a href={expense.receiptUrl} target="_blank" rel="noreferrer"
                    className="text-sm text-[var(--brand)] hover:underline">
                    View receipt
                  </a>
                </div>
              )}
            </div>

            {expense.notes && (
              <div className="pt-2 border-t border-[var(--border)]">
                <p className="text-xs text-[var(--muted)] mb-0.5">Notes</p>
                <p className="text-sm text-[var(--foreground)] whitespace-pre-wrap">{expense.notes}</p>
              </div>
            )}

            {/* Attribution */}
            <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--muted)] space-y-0.5">
              {creatorName && <p>Created by {creatorName}</p>}
              {updaterName && <p>Last updated by {updaterName}</p>}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2">
            {canEdit && (
              <button
                onClick={() => setEditing(true)}
                className="px-4 py-2 text-sm font-medium rounded-md bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition"
              >
                Edit
              </button>
            )}
            {canDelete && (
              <form action={deleteExpense}>
                <input type="hidden" name="id" value={expense.id} />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium rounded-md text-red-600 hover:bg-red-50 ring-1 ring-red-200 transition"
                  onClick={(e) => { if (!confirm("Delete this expense?")) e.preventDefault(); }}
                >
                  Delete
                </button>
              </form>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Edit mode */}
          <div className="rounded-lg ring-1 ring-[var(--border)] bg-[var(--surface)] p-6">
            <ExpenseForm
              action={updateExpense}
              categories={categories}
              expense={expense}
              submitLabel="Save changes"
            />
          </div>
          <button
            onClick={() => setEditing(false)}
            className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition"
          >
            ← Cancel
          </button>
        </>
      )}
    </div>
  );
}
