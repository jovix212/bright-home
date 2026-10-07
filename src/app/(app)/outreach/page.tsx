import Link from "next/link";
import { Suspense } from "react";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { hasPermission, requirePermission } from "@/lib/auth";
import { parseDateRange } from "@/lib/date-range";
import { PageHeader } from "@/components/PageHeader";
import { CreatorChip } from "@/components/CreatorChip";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";
import { pageNumber } from "@/lib/date-range";
import { loadCreators } from "@/lib/users";
import { formatDateShort } from "@/lib/format";
import { OUTREACH_STATUSES, type OutreachStatus } from "@/lib/outreach";
import { OutreachDateRangeFilter } from "./OutreachDateRangeFilter";
import { StatusFilter } from "./StatusFilter";
import { StatusSelect } from "./StatusSelect";

const PER_PAGE = 25;

export default async function OutreachPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    q?: string;
    page?: string;
    status?: string;
    sort?: string;
  }>;
}) {
  const user = await requirePermission("outreach.view");
  const [canCreate, canEdit, canExport] = await Promise.all([
    hasPermission(user, "outreach.create"),
    hasPermission(user, "outreach.edit"),
    hasPermission(user, "data.export"),
  ]);
  const { from, to, q, page, status, sort } = await searchParams;
  const searchQuery = (q ?? "").trim();
  const statusFilter = OUTREACH_STATUSES.includes(status as OutreachStatus)
    ? (status as OutreachStatus)
    : "";
  const nameSort = sort === "az" ? "asc" : sort === "za" ? "desc" : null;
  const currentPage = pageNumber(page);

  const where: Prisma.OutreachWhereInput = {};
  const dateFilter = parseDateRange(from, to);
  if (dateFilter) where.date = dateFilter;
  if (statusFilter) where.status = statusFilter;
  if (searchQuery) {
    where.OR = [
      { businessName: { contains: searchQuery, mode: "insensitive" } },
      { contactName: { contains: searchQuery, mode: "insensitive" } },
      { sector: { contains: searchQuery, mode: "insensitive" } },
      { source: { contains: searchQuery, mode: "insensitive" } },
      { remarks: { contains: searchQuery, mode: "insensitive" } },
    ];
  }

  const [[records, total], statusGroups] = await Promise.all([
    prisma.$transaction([
      prisma.outreach.findMany({
        where,
        orderBy: nameSort
          ? [{ businessName: nameSort }, { id: "desc" }]
          : [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (currentPage - 1) * PER_PAGE,
        take: PER_PAGE,
      }),
      prisma.outreach.count({ where }),
    ]),
    prisma.outreach.groupBy({
      by: ["status"],
      where,
      _count: true,
      orderBy: { status: "asc" },
    }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);
  const updaterIds = records
    .map((record) => record.updatedById ?? record.contactedById)
    .filter(Boolean) as string[];
  const creators = await loadCreators(updaterIds);

  const nextNameSort = nameSort === "asc" ? "za" : nameSort === "desc" ? "" : "az";
  const nameSortParams = new URLSearchParams();
  if (from) nameSortParams.set("from", from);
  if (to) nameSortParams.set("to", to);
  if (searchQuery) nameSortParams.set("q", searchQuery);
  if (statusFilter) nameSortParams.set("status", statusFilter);
  if (nextNameSort) nameSortParams.set("sort", nextNameSort);
  const nameSortHref = `/outreach?${nameSortParams.toString()}`;

  const countFor = (value: string) =>
    statusGroups.find((group) => group.status === value)?._count ?? 0;
  const appointmentCount = countFor("APPOINTMENT_DONE");
  const convertedCount = countFor("CONVERTED");
  const isFiltered = Boolean(from || to || searchQuery || statusFilter);

  return (
    <>
      <PageHeader
        title="Outreach"
        subtitle={`${total} record${total === 1 ? "" : "s"}${isFiltered ? " matching" : ""}`}
        actions={
          canCreate ? (
            <Link
              href="/outreach/new"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition"
            >
              + Add outreach
            </Link>
          ) : undefined
        }
      />

      <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto space-y-6">
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <SummaryCard label={isFiltered ? "Results" : "Total outreach"} value={total} />
          <SummaryCard label="Appointment Done" value={appointmentCount} />
          <SummaryCard label="Converted" value={convertedCount} success />
        </div>

        <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
          <div className="w-full lg:max-w-xs">
            <Suspense>
              <SearchInput placeholder="Search name, sector, source, remarks…" />
            </Suspense>
          </div>
          <div className="w-full lg:w-auto">
            <Suspense>
              <StatusFilter status={statusFilter} />
            </Suspense>
          </div>
          <div className="flex-1 min-w-0">
            <Suspense>
              <OutreachDateRangeFilter from={from ?? ""} to={to ?? ""} canExport={canExport} />
            </Suspense>
          </div>
        </div>

        {records.length === 0 ? (
          <div className="rounded-2xl border border-border bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            {isFiltered ? (
              "No outreach records matching your filters."
            ) : (
              <>
                No outreach yet.
                {canCreate && (
                  <> <Link href="/outreach/new" className="text-[var(--brand-dark)] underline">Add your first</Link>.</>
                )}
              </>
            )}
          </div>
        ) : (
          <>
            <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-[var(--surface-soft)]">
                    {[
                      "Date",
                      "Business Name",
                      "Sector",
                      "Updated By",
                      "Source",
                      "Status",
                      "Remarks",
                    ].map((heading) => (
                      <th key={heading} className="text-left px-4 py-3 text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold whitespace-nowrap">
                        {heading === "Business Name" ? (
                          <Link
                            href={nameSortHref}
                            title={nameSort === "asc" ? "Sorted A–Z — click for Z–A" : nameSort === "desc" ? "Sorted Z–A — click to reset" : "Sort A–Z"}
                            className="inline-flex items-center gap-1 hover:text-[var(--foreground)] transition-colors"
                          >
                            {heading}
                            <span className="inline-flex flex-col leading-none text-[7px]">
                              <span className={nameSort === "asc" ? "text-[var(--brand-dark)]" : "opacity-40"}>▲</span>
                              <span className={nameSort === "desc" ? "text-[var(--brand-dark)]" : "opacity-40"}>▼</span>
                            </span>
                          </Link>
                        ) : heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((record) => {
                    const updaterId = record.updatedById ?? record.contactedById;
                    const href = `/outreach/${record.id}`;
                    return (
                      <tr key={record.id} className="hover:bg-[var(--surface-soft)] transition-colors">
                        <td className="p-0">
                          <Link href={href} className="block px-4 py-3 text-[var(--muted)] font-mono tabular-nums whitespace-nowrap text-xs">
                            {formatDateShort(record.date)}
                          </Link>
                        </td>
                        <td className="p-0 min-w-[240px] align-middle">
                          <Link href={href} className="block px-4 py-3 font-medium hover:underline leading-snug">
                            {record.businessName}
                          </Link>
                        </td>
                        <td className="p-0">
                          <Link href={href} className="block px-4 py-3 text-[var(--muted)] whitespace-nowrap">
                            {record.sector}
                          </Link>
                        </td>
                        <td className="p-0">
                          <Link href={href} className="block px-4 py-3 whitespace-nowrap">
                            {updaterId ? <CreatorChip user={creators.get(updaterId)} prefix="" /> : <span className="text-[var(--muted-soft)]">—</span>}
                          </Link>
                        </td>
                        <td className="p-0">
                          <Link href={href} className="block px-4 py-3 text-[var(--muted)] whitespace-nowrap">
                            {record.source}
                          </Link>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusSelect id={record.id} status={record.status} canEdit={canEdit} />
                        </td>
                        <td className="p-0 w-full max-w-0 align-middle">
                          <Link href={href} title={record.remarks ?? undefined} className="block px-4 py-3 text-[var(--muted)] truncate">
                            {record.remarks ?? "—"}
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={currentPage}
              totalPages={totalPages}
              makeHref={(nextPage) => {
                const params = new URLSearchParams();
                if (from) params.set("from", from);
                if (to) params.set("to", to);
                if (searchQuery) params.set("q", searchQuery);
                if (statusFilter) params.set("status", statusFilter);
                if (nameSort) params.set("sort", nameSort === "asc" ? "az" : "za");
                if (nextPage > 1) params.set("page", String(nextPage));
                return `/outreach?${params.toString()}`;
              }}
            />
          </>
        )}
      </div>
    </>
  );
}

function SummaryCard({
  label,
  value,
  success = false,
}: {
  label: string;
  value: number;
  success?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-border bg-[var(--surface)] p-3.5 sm:p-5">
      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-medium truncate">
        {label}
      </div>
      <div className={`mt-2 text-xl sm:text-2xl font-semibold ${success ? "text-[var(--success)]" : ""}`}>
        {value}
      </div>
    </div>
  );
}
