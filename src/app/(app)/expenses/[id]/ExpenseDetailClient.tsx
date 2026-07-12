"use client";

import { useState } from "react";
import { ExpenseForm } from "../ExpenseForm";
import { updateExpense, deleteExpense } from "@/app/actions/expenses";
import { ConfirmSubmit } from "@/components/ConfirmDialog";
import { CreatorChip } from "@/components/CreatorChip";
import type { CreatorBadge } from "@/components/CreatorChip";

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
  createdById: string | null;
  updatedById: string | null;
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

function formatDateTime(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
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
  creator,
  updater,
}: {
  expense: Expense;
  categories: Category[];
  canEdit: boolean;
  canDelete: boolean;
  creator?: CreatorBadge;
  updater?: CreatorBadge;
}) {
  const [editing, setEditing] = useState(false);

  const showUpdater = updater && expense.createdById !== expense.updatedById;

  return (
    <div className="space-y-4">
      {!editing ? (
        <>
          {/* ── Main card ── */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[var(--foreground)]">{expense.vendor}</h2>
                <p className="text-sm text-[var(--muted)] mt-0.5">{formatDate(expense.date)}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-2xl font-bold text-[var(--foreground)]">{formatCurrency(expense.amount)}</p>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand-dark)] font-medium">
                  {expense.category}
                </span>
              </div>
            </div>

            {/* Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--border)]">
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
              <div className="pt-4 border-t border-[var(--border)]">
                <p className="text-xs text-[var(--muted)] mb-1">Notes</p>
                <p className="text-sm text-[var(--foreground)] whitespace-pre-wrap">{expense.notes}</p>
              </div>
            )}
          </div>

          {/* ── Attribution panel ── */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] px-5 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <p className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Recorded by</p>
                <CreatorChip user={creator} size="md" prefix="" />
              </div>
              <p className="text-xs text-[var(--muted)]">{formatDateTime(expense.createdAt)}</p>
            </div>

            {showUpdater && (
              <div className="flex items-center justify-between pt-3 border-t border-[var(--border)]">
                <div className="space-y-0.5">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Last edited by</p>
                  <CreatorChip user={updater} size="md" prefix="" />
                </div>
                <p className="text-xs text-[var(--muted)]">{formatDateTime(expense.updatedAt)}</p>
              </div>
            )}
          </div>

          {/* ── Actions ── */}
          <div className="flex gap-2">
            {canEdit && (
              <button
                onClick={() => setEditing(true)}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white transition"
              >
                Edit
              </button>
            )}
            {canDelete && (
              <form action={deleteExpense}>
                <input type="hidden" name="id" value={expense.id} />
                <ConfirmSubmit
                  message="Delete this expense? This cannot be undone."
                  confirmLabel="Delete"
                  className="px-4 py-2 text-sm font-medium rounded-lg text-red-600 hover:bg-red-50 ring-1 ring-red-200 transition"
                >
                  Delete
                </ConfirmSubmit>
              </form>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6">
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
