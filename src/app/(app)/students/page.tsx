import Link from "next/link";
import { Suspense } from "react";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";
import { ExportButton } from "@/components/ExportButton";
import { requireUser, hasPermission } from "@/lib/auth";
import { pageNumber } from "@/lib/date-range";

import { studentBillingScope } from "@/lib/billing-access";

const PER_PAGE = 25;

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const user = await requireUser();
  const canExport = await hasPermission(user, "data.export");
  const canCreate = await hasPermission(user, "student.create");
  const { q, page } = await searchParams;
  const searchQuery = (q ?? "").trim();
  const currentPage = pageNumber(page);
  const monthToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const currentMonth = monthToday.slice(0, 7);

  const where: Prisma.StudentWhereInput = searchQuery
    ? {
        OR: [
          { name: { contains: searchQuery, mode: "insensitive" } },
          { parentName: { contains: searchQuery, mode: "insensitive" } },
          { parentPhone: { contains: searchQuery, mode: "insensitive" } },
        ],
      }
    : {};

  Object.assign(where, await studentBillingScope(user));
  const [students, total, activeCount] = await prisma.$transaction([
    prisma.student.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: {
        _count: { select: { invoices: true } },
        enrollments: {
          where: {
            startMonth: { lte: currentMonth },
            OR: [{ endMonth: null }, { endMonth: { gt: currentMonth } }],
          },
          select: { feePlan: { select: { level: true, subject: { select: { name: true } } } } },
        },
      },
      skip: (currentPage - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.student.count({ where }),
    prisma.student.count({ where: { ...where, active: true } }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);

  // Export mirrors the active search; the label becomes part of the filename.
  const exportParams = new URLSearchParams();
  if (searchQuery) {
    exportParams.set("q", searchQuery);
    exportParams.set("label", searchQuery.slice(0, 20));
  }
  const exportQuery = exportParams.toString() ? `?${exportParams.toString()}` : "";

  return (
    <>
      <PageHeader
        title="Students"
        subtitle={`${activeCount} active · ${total} total${searchQuery ? " matching" : ""}`}
        actions={
          canCreate ? (
            <Link href="/students/new"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition">
              + Add student
            </Link>
          ) : undefined
        }
      />

      <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto">
        {/* Search + export */}
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="w-full sm:max-w-xs">
            <Suspense>
              <SearchInput placeholder="Search student, parent or phone…" />
            </Suspense>
          </div>
          <div className="sm:flex-1" />
          {canExport && (
            <ExportButton
              href={`/api/students/export${exportQuery}`}
              disabled={total === 0}
            />
          )}
        </div>

        {students.length === 0 ? (
          <div className="rounded-2xl border border-border bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            {searchQuery ? (
              "No students match your search."
            ) : (
              <>
                No students yet.{" "}
                <Link href="/students/new" className="text-[var(--brand-dark)] underline">Add your first one</Link>.
              </>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
            {/* Header — desktop only */}
            <div className="hidden lg:grid lg:grid-cols-[minmax(130px,1.1fr)_minmax(150px,1.1fr)_minmax(190px,1.5fr)_72px_92px_24px] lg:items-center px-5 py-3 border-b border-border bg-[var(--surface-soft)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Student</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Parent contact</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Current subjects</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold text-center">Invoices</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Status</div>
              <div />
            </div>

            {/* Rows */}
            <ul className="divide-y divide-border">
              {students.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/students/${s.id}`}
                    className="block lg:grid lg:grid-cols-[minmax(130px,1.1fr)_minmax(150px,1.1fr)_minmax(190px,1.5fr)_72px_92px_24px] lg:items-center px-5 py-3.5 hover:bg-[var(--surface-soft)] transition"
                  >
                    {/* Keep the student identifier first at both screen sizes. */}
                    <div className="lg:col-start-1 lg:row-start-1 flex items-center gap-3 min-w-0 mb-2 lg:mb-0">
                      <div className="h-8 w-8 rounded-full bg-[var(--brand-soft)] flex items-center justify-center text-[12px] font-semibold text-[var(--brand-dark)] shrink-0">
                        {s.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="text-sm font-medium truncate">{s.name}</div>
                    </div>
                    <div className="lg:col-start-2 lg:row-start-1 text-sm text-[var(--foreground)] truncate mb-1 lg:mb-0">
                      {s.parentName}
                      <span className="block text-xs text-[var(--muted)] mt-1">{s.parentPhone}</span>
                    </div>

                    <div className="lg:col-start-3 lg:row-start-1 text-xs text-[var(--muted)] mb-2 lg:mb-0">
                      {[...new Set(s.enrollments.map((e) => e.feePlan.level))].join(", ") || "No current subjects"}
                      {s.enrollments.length > 0 && (
                        <span className="block text-[11px] mt-1 truncate">
                          {[...new Set(s.enrollments.map((e) => e.feePlan.subject.name))].join(" · ")}
                        </span>
                      )}
                    </div>

                    {/* Mobile: compact status metadata */}
                    <div className="lg:contents flex flex-wrap items-center gap-3 text-xs">
                      <div className="lg:col-start-4 lg:row-start-1 text-sm text-[var(--muted)] tabular-nums lg:text-center">
                        <span className="lg:sr-only">Invoices: </span>
                        {s._count.invoices}
                      </div>
                      <div className="lg:col-start-5 lg:row-start-1">
                        {s.active ? (
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-[var(--success)]/10 text-[var(--success)]">Active</span>
                        ) : (
                          <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-[var(--border)] text-[var(--muted)]">Inactive</span>
                        )}
                      </div>
                      <div className="lg:col-start-6 lg:row-start-1 lg:flex lg:justify-end text-[var(--muted-soft)]">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Pagination */}
        <div className="mt-6">
          <Pagination
            page={currentPage}
            totalPages={totalPages}
            makeHref={(p) => {
              const href = new URLSearchParams();
              if (searchQuery) href.set("q", searchQuery);
              if (p > 1) href.set("page", String(p));
              return `/students?${href.toString()}`;
            }}
          />
        </div>
      </div>
    </>
  );
}
