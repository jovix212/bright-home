import Link from "next/link";
import { Suspense } from "react";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";

const COLS = "1fr 1fr 150px 80px 110px 44px";
const PER_PAGE = 25;

export default async function StudentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q, page } = await searchParams;
  const searchQuery = (q ?? "").trim();
  const currentPage = Math.max(1, parseInt(page ?? "1", 10) || 1);

  const where: Prisma.StudentWhereInput = searchQuery
    ? { name: { contains: searchQuery, mode: "insensitive" } }
    : {};

  const [students, total, activeCount] = await prisma.$transaction([
    prisma.student.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      include: { _count: { select: { invoices: true } } },
      skip: (currentPage - 1) * PER_PAGE,
      take: PER_PAGE,
    }),
    prisma.student.count({ where }),
    prisma.student.count({ where: { ...where, active: true } }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);

  return (
    <>
      <PageHeader
        title="Students"
        subtitle={`${activeCount} active · ${total} total${searchQuery ? " matching" : ""}`}
        actions={
          <Link href="/students/new"
            className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition">
            + Add student
          </Link>
        }
      />

      <div className="px-4 md:px-10 pb-12 max-w-5xl mx-auto">
        {/* Search */}
        <div className="mb-5 max-w-xs">
          <Suspense>
            <SearchInput placeholder="Search student name…" />
          </Suspense>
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
            {/* Header */}
            <div style={{ display: "grid", gridTemplateColumns: COLS, alignItems: "center" }}
              className="px-5 py-3 border-b border-border bg-[var(--surface-soft)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Student</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Parent</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Phone</div>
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
                    style={{ display: "grid", gridTemplateColumns: COLS, alignItems: "center" }}
                    className="px-5 py-3.5 hover:bg-[var(--surface-soft)] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-[var(--brand-soft)] flex items-center justify-center text-[12px] font-semibold text-[var(--brand-dark)] shrink-0">
                        {s.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="text-sm font-medium truncate">{s.name}</div>
                    </div>
                    <div className="text-sm text-[var(--foreground)] truncate">{s.parentName}</div>
                    <div className="text-sm text-[var(--muted)] truncate">{s.parentPhone}</div>
                    <div className="text-sm text-[var(--muted)] tabular-nums text-center">{s._count.invoices}</div>
                    <div>
                      {s.active ? (
                        <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-[var(--success)]/10 text-[var(--success)]">Active</span>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded-full font-medium bg-[var(--border)] text-[var(--muted)]">Inactive</span>
                      )}
                    </div>
                    <div className="flex justify-end text-[var(--muted-soft)]">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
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
