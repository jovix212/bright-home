import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { CreatorChip } from "@/components/CreatorChip";
import { loadCreators } from "@/lib/users";
import { DateRangeFilter } from "./DateRangeFilter";

function formatCurrency(amount: number) {
  return `RM ${amount.toFixed(2)}`;
}

function formatDate(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" });
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const user = await requireUser();
  const canCreate = await hasPermission(user, "expense.create");
  const { from, to } = await searchParams;

  const where: { date?: { gte?: Date; lte?: Date } } = {};
  if (from || to) {
    where.date = {};
    if (from) where.date.gte = new Date(from);
    if (to) {
      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999);
      where.date.lte = toDate;
    }
  }

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: { date: "desc" },
  });

  const creators = await loadCreators(expenses.map((e) => e.createdById));

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisMonth = expenses.filter((e) => new Date(e.date) >= monthStart);
  const monthTotal = thisMonth.reduce((sum, e) => sum + e.amount, 0);

  const catTotals: Record<string, number> = {};
  expenses.forEach((e) => {
    catTotals[e.category] = (catTotals[e.category] ?? 0) + e.amount;
  });
  const topCategories = Object.entries(catTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);

  const isFiltered = !!(from || to);

  return (
    <>
      <PageHeader
        title="Expenses"
        actions={
          canCreate ? (
            <Link
              href="/expenses/new"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
            >
              + Record expense
            </Link>
          ) : undefined
        }
      />

      <div className="px-10 pb-12 max-w-5xl mx-auto">
        {/* Summary cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-xs text-[var(--muted)] mb-1">{isFiltered ? "Filtered total" : "This month"}</p>
            <p className="text-lg font-semibold text-[var(--foreground)]">{formatCurrency(isFiltered ? totalAmount : monthTotal)}</p>
          </div>
          <div className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-4">
            <p className="text-xs text-[var(--muted)] mb-1">Transactions</p>
            <p className="text-lg font-semibold text-[var(--foreground)]">{isFiltered ? expenses.length : thisMonth.length}</p>
          </div>
          {topCategories.map(([cat, total]) => (
            <div key={cat} className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-4">
              <p className="text-xs text-[var(--muted)] mb-1 truncate">{cat}</p>
              <p className="text-lg font-semibold text-[var(--foreground)]">{formatCurrency(total)}</p>
            </div>
          ))}
        </div>

        {/* Date range filter + export */}
        <Suspense>
          <DateRangeFilter from={from ?? ""} to={to ?? ""} />
        </Suspense>

        {/* Expense table */}
        {expenses.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            {isFiltered
              ? "No expenses found for the selected date range."
              : <>No expenses recorded yet.{canCreate && <> Click <Link href="/expenses/new" className="text-[var(--brand-dark)] underline">Record expense</Link> to add one.</>}</>
            }
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)]">
                  <th className="text-left px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider">Date</th>
                  <th className="text-left px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider">Vendor</th>
                  <th className="text-left px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider">Category</th>
                  <th className="text-left px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider hidden sm:table-cell">Description</th>
                  <th className="text-right px-5 py-3 text-[10px] font-semibold text-[var(--muted-soft)] uppercase tracking-wider">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-[var(--surface-soft)] transition-colors">
                    <td className="px-5 py-3.5 text-[var(--muted)] whitespace-nowrap text-xs">{formatDate(e.date)}</td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-[var(--foreground)]">
                        <Link href={`/expenses/${e.id}`} className="hover:underline">{e.vendor}</Link>
                      </div>
                      {e.createdById && (
                        <div className="mt-0.5">
                          <CreatorChip user={creators.get(e.createdById)} size="sm" />
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--brand-soft)] text-[var(--brand-dark)] font-medium">
                        {e.category}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-[var(--muted)] hidden sm:table-cell truncate max-w-[200px] text-sm">
                      {e.description ?? "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right font-semibold text-[var(--foreground)] whitespace-nowrap">
                      {formatCurrency(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[var(--border)] bg-[var(--surface-soft)]">
                  <td colSpan={4} className="px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">
                    Total ({expenses.length} {expenses.length === 1 ? "record" : "records"})
                  </td>
                  <td className="px-5 py-3 text-right font-bold text-[var(--foreground)]">
                    {formatCurrency(totalAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
