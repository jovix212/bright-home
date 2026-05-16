"use client";

import { useRef } from "react";

type Category = { id: string; name: string };

type ExpenseData = {
  id?: string;
  date?: Date | string;
  category?: string;
  vendor?: string;
  description?: string | null;
  amount?: number;
  paymentMethod?: string | null;
  receiptUrl?: string | null;
  notes?: string | null;
  isOneTime?: boolean;
};

export function ExpenseForm({
  action,
  categories,
  expense,
  submitLabel = "Save",
}: {
  action: (formData: FormData) => Promise<void>;
  categories: Category[];
  expense?: ExpenseData;
  submitLabel?: string;
}) {
  const formatDate = (d?: Date | string) => {
    if (!d) return new Date().toISOString().slice(0, 10);
    const dt = typeof d === "string" ? new Date(d) : d;
    return dt.toISOString().slice(0, 10);
  };

  return (
    <form action={action} className="space-y-5">
      {expense?.id && <input type="hidden" name="id" value={expense.id} />}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Date</label>
          <input
            name="date"
            type="date"
            required
            defaultValue={formatDate(expense?.date)}
            className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Amount (RM)</label>
          <input
            name="amount"
            type="number"
            step="0.01"
            min="0"
            required
            defaultValue={expense?.amount ?? ""}
            placeholder="0.00"
            className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Category</label>
          <select
            name="category"
            required
            defaultValue={expense?.category ?? ""}
            className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
          >
            <option value="">Select category…</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Vendor / Payee</label>
          <input
            name="vendor"
            required
            defaultValue={expense?.vendor ?? ""}
            placeholder="e.g. Tesco, TNB"
            className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1">Description</label>
        <input
          name="description"
          defaultValue={expense?.description ?? ""}
          placeholder="Brief description (optional)"
          className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Payment Method</label>
          <select
            name="paymentMethod"
            defaultValue={expense?.paymentMethod ?? ""}
            className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
          >
            <option value="">— select —</option>
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Credit Card">Credit Card</option>
            <option value="Debit Card">Debit Card</option>
            <option value="E-wallet">E-wallet</option>
            <option value="Cheque">Cheque</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-[var(--muted)] mb-1">Receipt URL <span className="text-[var(--muted-soft)]">(optional)</span></label>
          <input
            name="receiptUrl"
            type="url"
            defaultValue={expense?.receiptUrl ?? ""}
            placeholder="https://…"
            className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)]"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[var(--muted)] mb-1">Notes <span className="text-[var(--muted-soft)]">(optional)</span></label>
        <textarea
          name="notes"
          rows={2}
          defaultValue={expense?.notes ?? ""}
          placeholder="Any additional notes…"
          className="w-full px-3 py-2 text-sm rounded-md ring-1 ring-[var(--border)] focus:ring-2 focus:ring-[var(--brand)] outline-none bg-[var(--surface)] resize-none"
        />
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          name="isOneTime"
          value="true"
          defaultChecked={expense?.isOneTime ?? false}
          className="accent-[var(--brand)]"
        />
        <span className="text-sm text-[var(--foreground)]">One-time expense <span className="text-[var(--muted)] text-xs">(not recurring)</span></span>
      </label>

      <div className="pt-2">
        <button
          type="submit"
          className="px-5 py-2 rounded-md bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
