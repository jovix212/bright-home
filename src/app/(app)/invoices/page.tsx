import Link from "next/link";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { SearchInput } from "@/components/SearchInput";
import { Pagination } from "@/components/Pagination";
import { ExportButton } from "@/components/ExportButton";
import { requireUser, hasPermission } from "@/lib/auth";
import { formatRM, formatDateShort, statusLabel } from "@/lib/format";
import { pageNumber } from "@/lib/date-range";

import { studentBillingScope } from "@/lib/billing-access";
import { FEATURES } from "@/config/features";
import { invoiceBalance } from "@/lib/teacher-calculation";

const PER_PAGE = 25;

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const user = await requireUser();
  const canExport = await hasPermission(user, "data.export");
  const canCreate = await hasPermission(user, "invoice.create");
  // Same rule the Unpaid fees page enforces, so this page never points at a door that won't open.
  const canOutstanding = FEATURES.studentAccounts && user.role !== "TEACHER" && (await hasPermission(user, "student.outstanding.view") || await hasPermission(user, "account.manage") || await hasPermission(user, "report.view"));
  const scope = await studentBillingScope(user);
  const params = await searchParams;
  const statusFilter = ["all", "draft", "sent", "paid"].includes(params.status ?? "")
    ? params.status!
    : "all";
  const searchQuery = (params.q ?? "").trim();
  const page = pageNumber(params.page);

  const searchOr: Prisma.InvoiceWhereInput[] | undefined = searchQuery
    ? [
        { student: { is: { name: { contains: searchQuery, mode: "insensitive" } } } },
        ...(/^\d+$/.test(searchQuery) && Number(searchQuery) <= 2_147_483_647
          ? [{ number: Number(searchQuery) }]
          : []),
      ]
    : undefined;

  const where: Prisma.InvoiceWhereInput = {
    student: { is: scope },
    ...(statusFilter !== "all" ? { status: statusFilter.toUpperCase() } : {}),
    ...(searchOr ? { OR: searchOr } : {}),
  };

  const [[invoices, total], counts] = await Promise.all([
    prisma.$transaction([
      prisma.invoice.findMany({
        orderBy: { createdAt: "desc" },
        where,
        include: { student: true, items: true, allocations: true },
        skip: (page - 1) * PER_PAGE,
        take: PER_PAGE,
      }),
      prisma.invoice.count({ where }),
    ]),
    prisma.invoice.groupBy({
      by: ["status"],
      _count: true,
      where: { student: { is: scope }, ...(searchOr ? { OR: searchOr } : {}) },
      orderBy: { status: "asc" },
    }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);

  // Export carries the active status tab and search, so the spreadsheet holds
  // exactly the rows on screen.
  const exportParams = new URLSearchParams();
  if (statusFilter !== "all") exportParams.set("status", statusFilter);
  if (searchQuery) exportParams.set("q", searchQuery);
  exportParams.set("label", statusFilter === "all" ? "All" : statusLabel(statusFilter.toUpperCase()));
  const exportQuery = `?${exportParams.toString()}`;

  const countMap: Record<string, number> = { all: 0 };
  for (const c of counts) {
    countMap[c.status.toLowerCase()] = c._count;
    countMap.all += c._count;
  }

  const filters = [
    { key: "all",   label: "All"   },
    { key: "draft", label: "Draft" },
    { key: "sent",  label: "Unpaid" },
    { key: "paid",  label: "Paid"  },
  ];

  return (
    <>
      <PageHeader
        title="Invoices & receipts"
        subtitle={canOutstanding ? "Find any invoice or receipt. To see who owes money, open Unpaid fees." : "Find any invoice or receipt."}
        actions={
          canOutstanding ? <Link href="/invoices/outstanding" className="ops-button-secondary">Unpaid fees</Link> : canCreate ? (
            <Link href="/invoices/new"
              className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition">
              + New Invoice
            </Link>
          ) : undefined
        }
      />

      <div className="ops-page">
        {/* Pill filters + search */}
        <div className="flex flex-wrap items-center gap-3 mb-5">
          <nav className="inv-filters flex flex-wrap gap-1" aria-label="Document status">
          {filters.map((f) => {
            const active = statusFilter === f.key;
            const href = new URLSearchParams();
            if (f.key !== "all") href.set("status", f.key);
            if (searchQuery) href.set("q", searchQuery);
            return (
              <Link
                key={f.key}
                aria-current={active ? "page" : undefined}
                href={`/invoices?${href.toString()}`}
                className={`px-3.5 py-1.5 text-[13px] transition flex items-center justify-between gap-2 ${
                  active ? "bg-[var(--foreground)] text-[var(--background)]" : "text-[var(--muted)] hover:bg-[var(--surface-soft)]"
                }`}
              >
                {f.label}
                <span className={`text-[11px] px-1.5 py-0.5 ${
                  active ? "bg-[var(--background)]/15" : "bg-[var(--border)] text-[var(--muted)]"
                }`}>
                  {countMap[f.key] ?? 0}
                </span>
              </Link>
            );
          })}
          </nav>
          <div className="flex-1 min-w-[220px] sm:max-w-xs sm:ml-auto">
            <SearchInput placeholder="Search student name or invoice #…" />
          </div>
          {canExport && (
            <ExportButton href={`/api/invoices/export${exportQuery}`} disabled={total === 0} />
          )}
        </div>

        {/* List */}
        {invoices.length === 0 ? (
          <div className="rounded-2xl border border-border bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            No invoices found.{canCreate && <>{" "}
            <Link href="/invoices/new" className="text-[var(--brand-dark)] underline">Create one</Link>.</>}
          </div>
        ) : (
          <div className="@container rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
            {/* Header — desktop only */}
            <div className="hidden @min-[880px]:grid @min-[880px]:grid-cols-[64px_minmax(160px,1fr)_88px_112px_128px_80px_20px] @min-[880px]:gap-x-3 @min-[880px]:items-center px-5 py-3 border-b border-border bg-[var(--surface-soft)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">#</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Student / Parent</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Type</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Date</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold text-right">Amount</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted-soft)] font-semibold">Status</div>
              <div />
            </div>

            {/* Rows */}
            <ul className="divide-y divide-border">
              {invoices.map((inv) => {
                const total = inv.items.reduce((s, it) => s + it.amount, 0);
                const isReceipt = inv.status === "PAID";
                return (
                  <li key={inv.id}>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="inv-card block @min-[880px]:grid @min-[880px]:grid-cols-[64px_minmax(160px,1fr)_88px_112px_128px_80px_20px] @min-[880px]:gap-x-3 @min-[880px]:items-center px-5 py-3.5 hover:bg-[var(--surface-soft)] transition"
                    >
                      {/* Phones: Counter-style row; name and amount first, the rest on one muted line. */}
                      <div className="inv-phone-row">
                        <div className="min-w-0"><div className="font-semibold truncate">{inv.student.name}</div><div className="inv-phone-meta">#{inv.number} · {isReceipt ? "Receipt" : "Invoice"} · {formatDateShort(inv.issueDate)}</div></div>
                        <div className="inv-phone-side"><div className={`tabular-nums font-semibold ${inv.status === "SENT" ? "text-[var(--calendar-red)]" : ""}`}>{formatRM(total)}</div><StatusPill status={inv.status} /></div>
                      </div>
                      {/* Mobile: number + student+parent */}
                      <div className="@min-[880px]:col-start-1 @min-[880px]:row-start-1 mb-2 @min-[880px]:mb-0">
                        <div className="font-mono text-xs text-[var(--muted-soft)]">#{inv.number}</div>
                      </div>
                      <div className="@min-[880px]:col-start-2 @min-[880px]:row-start-1 min-w-0 mb-3 @min-[880px]:mb-0">
                        <div className="text-sm font-medium truncate">{inv.student.name}</div>
                        <div className="text-xs text-[var(--muted-soft)] truncate">{inv.student.parentName}</div>
                      </div>

                      {/* Mobile: type + date + amount + status in metadata row */}
                      <div className="@min-[880px]:contents flex flex-wrap items-center gap-3 text-xs text-[var(--muted-soft)]">
                        <div className="@min-[880px]:col-start-3 @min-[880px]:row-start-1">
                          <span className={`text-[11px] px-2 py-0.5 ${
                            isReceipt ? "bg-[var(--info)]/10 text-[var(--info)]" : "bg-[var(--surface-soft)] text-[var(--muted)]"
                          }`}>
                            {isReceipt ? "Receipt" : "Invoice"}
                          </span>
                        </div>
                        <div className="@min-[880px]:col-start-4 @min-[880px]:row-start-1 text-sm text-[var(--muted)]">{formatDateShort(inv.issueDate)}</div>
                        <div className="@min-[880px]:col-start-5 @min-[880px]:row-start-1 @min-[880px]:text-right text-sm font-medium tabular-nums">{formatRM(total)}{invoiceBalance(inv).paid > 0 && !isReceipt && <p className="text-[10px] text-muted font-normal">{formatRM(invoiceBalance(inv).due)} due</p>}</div>
                        <div className="@min-[880px]:col-start-6 @min-[880px]:row-start-1"><StatusPill status={inv.status} /></div>
                        <div className="@min-[880px]:col-start-7 @min-[880px]:row-start-1 @min-[880px]:flex @min-[880px]:justify-end text-[var(--muted-soft)]">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="9 18 15 12 9 6" />
                          </svg>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Pagination */}
        <div className="mt-6">
          <Pagination
            page={page}
            totalPages={totalPages}
            makeHref={(p) => {
              const href = new URLSearchParams();
              if (statusFilter !== "all") href.set("status", statusFilter);
              if (searchQuery) href.set("q", searchQuery);
              if (p > 1) href.set("page", String(p));
              return `/invoices?${href.toString()}`;
            }}
          />
        </div>
      </div>
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  let cls = "bg-[var(--surface-soft)] text-[var(--muted)]";
  if (s === "PAID")  cls = "bg-[var(--success)]/10 text-[var(--success)]";
  if (s === "SENT")  cls = "bg-[var(--calendar-red)]/10 text-[var(--calendar-red)]";
  if (s === "DRAFT") cls = "bg-[var(--border)] text-[var(--muted)]";
  return (
    <span className={`text-[11px] px-2 py-0.5 font-medium ${cls}`}>
      {statusLabel(s)}
    </span>
  );
}
