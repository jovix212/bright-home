import Link from "next/link";
import { Suspense } from "react";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { CreatorChip } from "@/components/CreatorChip";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";
import { loadCreators } from "@/lib/users";
import { formatRM } from "@/lib/format";
import { pageNumber, parseDateRange } from "@/lib/date-range";
import { DateRangeFilter } from "./DateRangeFilter";
import { expenseDetailLocation, expenseEditorData, expenseListReturn, requireExpenseAccess } from "@/lib/expense-access";
import { ExpenseEditorProvider, ExpenseEditorButton, ExpenseEditorNotice } from "@/components/operations/ExpenseEditor";

const PER_PAGE = 25;

function formatDate(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "2-digit", month: "short", year: "numeric" });
}

// Show actual category summaries, without reserving empty cards when no data exists.
function SummaryCard({ label, value, sub, compact = false }: { label: string; value: string; sub?: string; compact?: boolean }) {
  return (
    <div className={`rounded-xl border border-border bg-surface p-4 ${compact ? "flex items-center justify-between gap-4" : ""}`}>
      <p className="text-xs text-[var(--muted)] mb-1 truncate">{label}</p>
      <p className="text-lg font-semibold text-[var(--foreground)]">{value}</p>
      {sub && <p className="text-xs text-muted mt-0.5 truncate">{sub}</p>}
    </div>
  );
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; q?: string; page?: string }>;
}) {
  const user = await requireExpenseAccess();
  const [canCreate, canExport, canEdit] = await Promise.all([
    hasPermission(user, "expense.create"), hasPermission(user, "data.export"), hasPermission(user, "expense.edit"),
  ]);
  const { from, to, q, page } = await searchParams;
  const searchQuery = (q ?? "").trim();
  const currentPage = pageNumber(page);

  const where: Prisma.ExpenseWhereInput = {};
  const dateFilter = parseDateRange(from, to);
  if (dateFilter) where.date = dateFilter;

  if (searchQuery) {
    where.OR = [
      { vendor: { contains: searchQuery, mode: "insensitive" } },
      { category: { contains: searchQuery, mode: "insensitive" } },
    ];
  }

  const isFiltered = !!(from || to || searchQuery);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  // Summary cards cover the full filtered set (this month when unfiltered), never just the current page.
  const summaryWhere: Prisma.ExpenseWhereInput = isFiltered ? where : { date: { gte: monthStart } };

  const [[expenses, total], filteredAgg, summaryAgg, categoryGroups, categories] = await Promise.all([
    prisma.$transaction([
      prisma.expense.findMany({
        where,
        orderBy: { date: "desc" },
        skip: (currentPage - 1) * PER_PAGE,
        take: PER_PAGE,
      }),
      prisma.expense.count({ where }),
    ]),
    prisma.expense.aggregate({ _sum: { amount: true }, where }),
    prisma.expense.aggregate({ _sum: { amount: true }, where: summaryWhere }),
    // summaryWhere, not where — these cards sit beside the headline total and
    // must cover the same period. Using `where` made an unfiltered page show a
    // this-month total next to all-time category figures.
    prisma.expense.groupBy({
      by: ["category"],
      where: summaryWhere,
      _sum: { amount: true },
      orderBy: { category: "asc" },
    }),
    canCreate || canEdit ? prisma.expenseCategory.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } }) : Promise.resolve([]),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);

  const creators = await loadCreators(expenses.map((e) => e.createdById));

  const totalAmount = filteredAgg._sum.amount ?? 0;
  const summaryTotal = summaryAgg._sum.amount ?? 0;
  const topCategories = categoryGroups
    .map((g) => [g.category, g._sum.amount ?? 0] as [string, number])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);
  const location = new URLSearchParams();
  if (from) location.set("from", from);
  if (to) location.set("to", to);
  if (searchQuery) location.set("q", searchQuery);
  if (currentPage > 1) location.set("page", String(currentPage));
  const returnTo = expenseListReturn(`/expenses?${location}`);

  return (
    <ExpenseEditorProvider records={expenses.map(expenseEditorData)} categories={categories} canCreate={canCreate} canEdit={canEdit} returnTo={returnTo}>
      <PageHeader
        title="Expenses"
        subtitle="Track centre spending and review expenses by date, vendor or category."
        actions={
          canCreate ? (
            <ExpenseEditorButton
              className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
            >
              + Record expense
            </ExpenseEditorButton>
          ) : undefined
        }
      />

      <div className="ops-page"><div>
        <ExpenseEditorNotice />
        {/* Summary cards — all cover the same period as the headline.
            No record-count card here: the table footer already reports it, and
            beside three ringgit figures a bare count read as noise. */}
        <div className={`grid grid-cols-1 ${topCategories.length === 1 ? "sm:grid-cols-2" : topCategories.length > 1 ? "sm:grid-cols-3" : ""} gap-3 mb-5`}>
          <SummaryCard
            label={isFiltered ? "Total in filter" : "Spent this month"}
            value={formatRM(summaryTotal)}
            compact={topCategories.length === 0}
          />
          {/* A bare "Salaries" heading reads as a fixed metric rather than
              "whatever you spent most on in this period", so the card is
              labelled by its rank and names the category underneath. */}
          {topCategories.map(([cat, total], i) => (
            <SummaryCard
              key={cat}
              label={i === 0 ? "Biggest category" : "2nd biggest"}
              value={formatRM(total)}
              sub={cat}
            />
          ))}
        </div>

        {/* Search + date range filter + export */}
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5 mb-5 space-y-4">
          <div className="w-full sm:max-w-sm">
            <Suspense><SearchInput placeholder="Search vendor or category…" /></Suspense>
          </div>
          <Suspense><DateRangeFilter from={from ?? ""} to={to ?? ""} canExport={canExport} /></Suspense>
        </div>

        {/* Expense table */}
        {expenses.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            {isFiltered
              ? "No expenses found matching your filters."
              : <>No expenses recorded yet.{canCreate && <> Click <ExpenseEditorButton className="text-[var(--brand-dark)] underline">Record expense</ExpenseEditorButton> to add one.</>}</>
            }
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-x-auto">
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
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-[var(--foreground)]">
                        <Link href={expenseDetailLocation(e.id, returnTo)} className="hover:underline">{e.vendor}</Link>
                        {canEdit && <ExpenseEditorButton expenseId={e.id} ariaLabel={`Edit ${e.vendor}`} className="ops-link text-xs">Edit</ExpenseEditorButton>}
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
                      {formatRM(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[var(--border)] bg-[var(--surface-soft)]">
                  <td colSpan={3} className="sm:hidden px-5 py-3 text-xs font-semibold text-muted">Total ({total} {total === 1 ? "record" : "records"})</td>
                  <td colSpan={4} className="hidden sm:table-cell px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">
                    Total ({total} {total === 1 ? "record" : "records"})
                  </td>
                  <td className="px-5 py-3 text-right font-bold text-[var(--foreground)]">
                    {formatRM(totalAmount)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="mt-6">
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            makeHref={(p) => {
              const href = new URLSearchParams();
              if (from) href.set("from", from);
              if (to) href.set("to", to);
              if (searchQuery) href.set("q", searchQuery);
              if (p > 1) href.set("page", String(p));
              return `/expenses?${href.toString()}`;
            }}
          />
        </div>
      </div></div>
    </ExpenseEditorProvider>
  );
}
