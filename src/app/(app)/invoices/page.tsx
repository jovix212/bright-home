import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { formatRM, formatDateShort, statusLabel } from "@/lib/format";

// Grid template shared between header and rows
const COLS = "80px 1fr 110px 140px 110px 110px 44px";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const statusFilter = params.status ?? "all";

  const invoices = await prisma.invoice.findMany({
    orderBy: { createdAt: "desc" },
    where: statusFilter !== "all" ? { status: statusFilter.toUpperCase() } : undefined,
    include: { student: true, items: true },
  });

  const counts = await prisma.invoice.groupBy({ by: ["status"], _count: true });
  const countMap: Record<string, number> = { all: 0 };
  for (const c of counts) {
    countMap[c.status.toLowerCase()] = c._count;
    countMap.all += c._count;
  }

  const filters = [
    { key: "all",   label: "All"   },
    { key: "draft", label: "Draft" },
    { key: "sent",  label: "Sent"  },
    { key: "paid",  label: "Paid"  },
  ];

  return (
    <>
      <PageHeader
        title="Invoices & Receipts"
        subtitle="All invoices. Once marked paid, they become receipts."
        actions={
          <Link href="/invoices/new"
            className="px-4 py-2 rounded-lg bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white text-sm font-medium transition">
            + New Invoice
          </Link>
        }
      />

      <div className="px-10 pb-12 max-w-5xl mx-auto">
        {/* Pill filters */}
        <div className="flex gap-1 mb-5">
          {filters.map((f) => {
            const active = statusFilter === f.key;
            return (
              <Link
                key={f.key}
                href={f.key === "all" ? "/invoices" : `/invoices?status=${f.key}`}
                className={`px-3.5 py-1.5 rounded-full text-[13px] transition flex items-center gap-2 ${
                  active ? "bg-[var(--foreground)] text-white" : "text-[var(--muted)] hover:bg-[var(--surface-soft)]"
                }`}
              >
                {f.label}
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                  active ? "bg-white/15 text-white" : "bg-[var(--border)] text-[var(--muted)]"
                }`}>
                  {countMap[f.key] ?? 0}
                </span>
              </Link>
            );
          })}
        </div>

        {/* List */}
        {invoices.length === 0 ? (
          <div className="rounded-2xl border border-border bg-[var(--surface)] p-12 text-center text-sm text-[var(--muted)]">
            No invoices found.{" "}
            <Link href="/invoices/new" className="text-[var(--brand-dark)] underline">Create one</Link>.
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-[var(--surface)] overflow-hidden">
            {/* Header */}
            <div style={{ display: "grid", gridTemplateColumns: COLS, alignItems: "center" }}
              className="px-5 py-3 border-b border-border bg-[var(--surface-soft)]">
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
                      style={{ display: "grid", gridTemplateColumns: COLS, alignItems: "center" }}
                      className="px-5 py-3.5 hover:bg-[var(--surface-soft)] transition"
                    >
                      <div className="font-mono text-xs text-[var(--muted-soft)]">#{inv.number}</div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{inv.student.name}</div>
                        <div className="text-xs text-[var(--muted-soft)] truncate">{inv.student.parentName}</div>
                      </div>
                      <div>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full ${
                          isReceipt ? "bg-[var(--info)]/10 text-[var(--info)]" : "bg-[var(--surface-soft)] text-[var(--muted)]"
                        }`}>
                          {isReceipt ? "Receipt" : "Invoice"}
                        </span>
                      </div>
                      <div className="text-sm text-[var(--muted)]">{formatDateShort(inv.issueDate)}</div>
                      <div className="text-right text-sm font-medium tabular-nums">{formatRM(total)}</div>
                      <div><StatusPill status={inv.status} /></div>
                      <div className="flex justify-end text-[var(--muted-soft)]">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  let cls = "bg-[var(--surface-soft)] text-[var(--muted)]";
  if (s === "PAID")  cls = "bg-[var(--success)]/10 text-[var(--success)]";
  if (s === "SENT")  cls = "bg-[var(--warning)]/10 text-[var(--warning)]";
  if (s === "DRAFT") cls = "bg-[var(--border)] text-[var(--muted)]";
  return (
    <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${cls}`}>
      {statusLabel(s)}
    </span>
  );
}
