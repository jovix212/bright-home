import Link from "next/link";
import { Suspense } from "react";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { CreatorChip } from "@/components/CreatorChip";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";
import { loadCreators } from "@/lib/users";
import { formatRM } from "@/lib/format";
import { DateRangeFilter } from "./DateRangeFilter";

const PER_PAGE = 25;

function formatDate(d: Date) {
  return new Date(d).toLocaleDateString("en-MY", { day: "2-digit", month: "short", year: "numeric" });
}

// `sub` renders in a reserved slot so cards with and without one stay the same
// height across the row.
function SummaryCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl ring-1 ring-[var(--border)] bg-[var(--surface)] p-4">
      <p className="text-xs text-[var(--muted)] mb-1 truncate">{label}</p>
      <p className="text-lg font-semibold text-[var(--foreground)]">{value}</p>
      <p className="text-xs text-[var(--muted-soft)] mt-0.5 truncate min-h-[1rem]">{sub ?? ""}</p>
    </div>
  );
}

export default async function ExpensesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; q?: string; page?: string }>;
}) {
  const user = await requireUser();
  const canCreate = await hasPermission(user, "expense.create");
  const canExport = await hasPermission(user, "data.export");
  const { from, to, q, page } = await searchParams;
  const searchQuery = (q ?? "").trim();
  const currentPage = Math.max(1, parseInt(page ?? "1", 10) || 1);

  const where: Prisma.ExpenseWhereInput = {};
  if (from || to) {
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (from) dateFilter.gte = new Date(from);
    if (to) {
      const toDate = new Date(to);
      toDate.setHours(23, 59, 59, 999);
      dateFilter.lte = toDate;
    }
    where.date = dateFilter;
  }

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

  const [[expenses, total], filteredAgg, summaryAgg, categoryGroups] = await Promise.all([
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
    prisma.expense.aggregate({ _sum: { amount: true }, _count: true, where: summaryWhere }),
    // summaryWhere, not where — these cards sit beside the headline total and
    // must cover the same period. Using `where` made an unfiltered page show a
    // this-month total next to all-time category figures.
    prisma.expense.groupBy({
      by: ["category"],
      where: summaryWhere,
      _sum: { amount: true },
      orderBy: { category: "asc" },
    }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);

  const creators = await loadCreators(expenses.map((e) => e.createdById));

  const totalAmount = filteredAgg._sum.amount ?? 0;
  const summaryTotal = summaryAgg._sum.amount ?? 0;
  const summaryCount = summaryAgg._count;
  const topCategories = categoryGroups
    .map((g) => [g.category, g._sum.amount ?? 0] as [string, number])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2);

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

      <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto">
        {/* Summary cards — all four cover the same period as the headline. */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <SummaryCard
            label={isFiltered ? "Total in filter" : "Spent this month"}
            value={formatRM(summaryTotal)}
          />
          <SummaryCard
            label={isFiltered ? "Expenses in filter" : "Expenses this month"}
            value={String(summaryCount)}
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
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center mb-6">
          <div className="w-full lg:max-w-xs">
            <Suspense>
              <SearchInput placeholder="Search vendor or category…" />
            </Suspense>
          </div>
          <div className="flex-1 min-w-0">
            <Suspense>
              <DateRangeFilter from={from ?? ""} to={to ?? ""} canExport={canExport} />
            </Suspense>
          </div>
        </div>

        {/* Expense table */}
        {expenses.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            {isFiltered
              ? "No expenses found matching your filters."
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
                      {formatRM(e.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-[var(--border)] bg-[var(--surface-soft)]">
                  <td colSpan={4} className="px-5 py-3 text-xs font-semibold text-[var(--muted)] uppercase tracking-wider">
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
      </div>
    </>
  );
}
