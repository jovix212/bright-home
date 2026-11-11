import Link from "next/link";
import { Suspense } from "react";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";
import { formatRM } from "@/lib/format";
import { pageNumber, parseDateRange } from "@/lib/date-range";
import { DateRangeFilter } from "./DateRangeFilter";
import { expenseDetailLocation, expenseEditorData, expenseListReturn, requireExpenseAccess } from "@/lib/expense-access";
import { ExpenseEditorProvider, ExpenseEditorButton, ExpenseEditorNotice } from "@/components/operations/ExpenseEditor";
import { PhoneFilters } from "@/components/PhoneFilters";

const PER_PAGE = 25;

function formatDate(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "short", year: "numeric" }).replace("Sept", "Sep");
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
        <div className="grid gap-3 mb-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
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
        <PhoneFilters active={[searchQuery, from, to].filter(Boolean).length}><div className="rounded-xl border border-border bg-surface p-4 sm:p-5 mb-5 space-y-4">
          <div className="w-full sm:max-w-sm">
            <Suspense><SearchInput placeholder="Search vendor or category…" /></Suspense>
          </div>
          <Suspense><DateRangeFilter from={from ?? ""} to={to ?? ""} canExport={canExport} /></Suspense>
        </div></PhoneFilters>

        {/* Expense table */}
        {expenses.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            {isFiltered
              ? "No expenses found matching your filters."
              : <>No expenses recorded yet.{canCreate && <> Click <ExpenseEditorButton className="text-[var(--brand-dark)] underline">Record expense</ExpenseEditorButton> to add one.</>}</>
            }
          </div>
        ) : (
          <section className="ops-card overflow-hidden">
            <h2 className="ops-card-title">{total} {total === 1 ? "expense" : "expenses"}<span className="ops-note">Total {formatRM(totalAmount)}</span></h2>
            {/* Desktop: one plain table; open an expense to edit it. */}
            <div className="ops-scroll bh-desk-only"><table className="ops-table">
              <thead><tr><th>Date</th><th>Vendor</th><th>Category</th><th>Description</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-muted">{formatDate(e.date)}</td>
                    <td><Link href={expenseDetailLocation(e.id, returnTo)} className="ops-link font-medium">{e.vendor}</Link></td>
                    <td>{e.category}</td>
                    <td className="text-muted">{e.description ?? "—"}</td>
                    <td className="text-right tabular-nums font-semibold whitespace-nowrap">{formatRM(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th colSpan={4}>Total · {total} {total === 1 ? "record" : "records"}</th><th className="text-right tabular-nums">{formatRM(totalAmount)}</th></tr></tfoot>
            </table></div>
            {/* Phones: one Counter-style row per expense; the whole row opens it. */}
            <ul className="bh-phone-only exp-phone-list">
              {expenses.map((e) => (
                <li key={e.id}><Link href={expenseDetailLocation(e.id, returnTo)}>
                  <span className="exp-phone-main"><strong>{e.vendor}</strong><b className="tabular-nums">{formatRM(e.amount)}</b></span>
                  <span className="exp-phone-meta">{[formatDate(e.date), e.category, e.description].filter(Boolean).join(" · ")}</span>
                </Link></li>
              ))}
              <li className="exp-phone-total"><span>Total · {total} {total === 1 ? "record" : "records"}</span><b className="tabular-nums">{formatRM(totalAmount)}</b></li>
            </ul>
          </section>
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
