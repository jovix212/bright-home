import Link from "next/link";
import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { getPermissionsForUser, requireUser } from "@/lib/auth";
import { formatRM, formatDateShort } from "@/lib/format";
import { getOrgSettings } from "@/lib/org";
import { parseDateRange } from "@/lib/date-range";
import { FEATURES } from "@/config/features";
import { OutreachStatsFilter } from "./OutreachStatsFilter";
import { invoiceBalance } from "@/lib/teacher-calculation";

export default async function TodayPage({
  searchParams,
}: {
  searchParams: Promise<{ ofrom?: string; oto?: string }>;
}) {
  const user = await requireUser();
  if (user.role === "TEACHER") {
    const { hasPermission } = await import("@/lib/auth");
    const allowed = FEATURES.tuitionBilling && await hasPermission(user, "invoice.monthly.create");
    return <div className="p-8 space-y-4"><h1 className="text-2xl font-medium">Your workspace</h1>{FEATURES.teachers && await prisma.teacher.findUnique({ where: { userId: user.id } }) && <Link href="/teachers" className="block underline">My teaching workload & statements</Link>}{allowed ? <><Link href="/students" className="block underline">Assigned billing students</Link><Link href="/invoices/monthly" className="block underline">Issue monthly invoices</Link></> : <p>Ask admin to enable billing access if you need to issue student invoices.</p>}</div>;
  }
  const { ofrom, oto } = await searchParams;
  const permissions = new Set(await getPermissionsForUser(user));
  const allowed = (key: string) => user.role === "OWNER" || permissions.has(key);
  const visible = {
    invoicing: FEATURES.invoicing,
    students: FEATURES.students,
    expenses: FEATURES.expenses,
    outreach: FEATURES.outreach && allowed("outreach.view"),
  };

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const org = await getOrgSettings();
  const attentionWindowMs = org.attentionDays * 24 * 60 * 60 * 1000;
  const windowEnd = new Date(+now + attentionWindowMs);

  // Each query runs only when its module is enabled; disabled modules get
  // inert empty results so the maths below stays unconditional.
  const outreachDateFilter = parseDateRange(ofrom, oto);

  const [studentCount, invoices6mo, recent, unpaidAgg, unpaidCount, attention, spendAgg, spendByCategory, outreachRecords] =
    await Promise.all([
      visible.students
        ? prisma.student.count({ where: { active: true } })
        : Promise.resolve(0),
      visible.invoicing
        ? prisma.invoice.findMany({
            where: { issueDate: { gte: sixMonthsAgo }, status: { in: ["SENT", "PAID"] } },
            select: { issueDate: true, status: true, items: { select: { amount: true } } },
          })
        : Promise.resolve([]),
      visible.invoicing
        ? prisma.invoice.findMany({
            take: 6,
            orderBy: { createdAt: "desc" },
            include: { student: true, items: true },
          })
        : Promise.resolve([]),
      visible.invoicing
        ? prisma.invoice.findMany({ where: { status: "SENT" }, include: { items: true, allocations: true } })
        : Promise.resolve([]),
      visible.invoicing
        ? prisma.invoice.count({ where: { status: "SENT" } })
        : Promise.resolve(0),
      // Needs attention — SENT invoices due within the configured window (or already overdue)
      visible.invoicing
        ? prisma.invoice.findMany({
            where: { status: "SENT", dueDate: { lte: windowEnd, not: null } },
            orderBy: { dueDate: "asc" },
            take: 5,
            include: { student: true, items: { select: { amount: true } }, allocations: true },
          })
        : Promise.resolve([]),
      // Money out, same month window as the revenue card beside it.
      visible.expenses
        ? prisma.expense.aggregate({
            _sum: { amount: true },
            _count: true,
            where: { date: { gte: monthStart } },
          })
        : Promise.resolve({ _sum: { amount: null }, _count: 0 }),
      visible.expenses
        ? prisma.expense.groupBy({
            by: ["category"],
            where: { date: { gte: monthStart } },
            _sum: { amount: true },
          })
        : Promise.resolve([] as { category: string; _sum: { amount: number | null } }[]),
      visible.outreach
        ? prisma.outreach.findMany({
            where: outreachDateFilter ? { date: outreachDateFilter } : undefined,
            select: { status: true },
          })
        : Promise.resolve([] as { status: string }[]),
    ]);

  const monthInvoices = invoices6mo.filter((i) => new Date(i.issueDate) >= monthStart);
  const totalThisMonth = monthInvoices.reduce(
    (s, i) => s + i.items.reduce((a, it) => a + it.amount, 0),
    0,
  );

  const unpaidTotal = unpaidAgg.reduce((s, inv) => s + invoiceBalance(inv).due, 0);

  const spentThisMonth = spendAgg._sum.amount ?? 0;
  const spendCount = spendAgg._count;
  // Billed this month minus spent this month. Deliberately billed rather than
  // collected, so it reconciles with the Revenue card directly above it — the
  // card labels this explicitly rather than calling it "profit".
  const netThisMonth = totalThisMonth - spentThisMonth;
  const topCost = [...spendByCategory]
    .map((g) => [g.category, g._sum.amount ?? 0] as [string, number])
    .sort((a, b) => b[1] - a[1])[0];

  // Clicking a "this month" card should land on the same set of rows it
  // counted, so both links carry the month as an explicit date range rather
  // than dropping the user into an unfiltered ledger.
  const isoDate = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const monthRange = `from=${isoDate(monthStart)}&to=${isoDate(monthEnd)}`;
  const spentHref = `/expenses?${monthRange}`;
  // Biggest cost additionally narrows to that category.
  const topCostHref = topCost
    ? `/expenses?${monthRange}&q=${encodeURIComponent(topCost[0])}`
    : spentHref;

  const outreachTotal = outreachRecords.length;
  const outreachAppointments = outreachRecords.filter((record) => record.status === "APPOINTMENT_DONE").length;
  const outreachConverted = outreachRecords.filter((record) => record.status === "CONVERTED").length;
  const outreachFiltered = Boolean(ofrom || oto);

  // Last 6 months revenue trend (sparkline data)
  const sparkData: number[] = [];
  for (let i = 5; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
    const sum = invoices6mo
      .filter((inv) => {
        const d = new Date(inv.issueDate);
        return d >= start && d <= end;
      })
      .reduce((s, inv) => s + inv.items.reduce((a, it) => a + it.amount, 0), 0);
    sparkData.push(sum);
  }

  const todayStr = now.toLocaleDateString("en-MY", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const firstName = user.name.split(" ")[0] ?? user.name;

  return (
    <div className="px-4 md:px-10 pt-10 pb-12 max-w-5xl mx-auto">
      {/* ── Greeting ── */}
      <div className="mb-8">
        <h1 className="text-[28px] font-semibold tracking-[-0.02em] leading-tight">
          Good {greeting()}, {firstName}.
        </h1>
        <p className="text-sm text-[var(--muted)] mt-1.5">{todayStr}</p>
      </div>

      {/* ── Bento layout — 3 explicit rows ── */}
      <div className="space-y-4">

        {/* ROW 1: Revenue (2/4) · Unpaid (1/4) · Students (1/4) */}
        {(visible.invoicing || visible.students) && (
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-4">
          {/* Revenue */}
          {visible.invoicing && (
          <BentoCard href="/invoices">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
                  Billed this month
                </div>
                <div className="mt-2 text-[34px] font-semibold tracking-tight leading-none">
                  {formatRM(totalThisMonth)}
                </div>
                <div className="mt-1.5 text-xs text-[var(--muted)]">
                  {monthInvoices.length} invoice{monthInvoices.length === 1 ? "" : "s"} issued · unpaid included
                </div>
              </div>
              <Sparkline data={sparkData} />
            </div>
          </BentoCard>
          )}

          {/* Unpaid */}
          {visible.invoicing && (
          <BentoCard href="/invoices?status=sent">
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Unpaid</div>
            <div className="mt-2 text-[28px] font-semibold tracking-tight leading-none text-[var(--warning)]">
              {unpaidCount}
            </div>
            <div className="mt-1.5 text-xs text-[var(--muted)]">{formatRM(unpaidTotal)} outstanding</div>
          </BentoCard>
          )}

          {/* Students */}
          {visible.students && (
          <BentoCard href="/students">
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Students</div>
            <div className="mt-2 text-[28px] font-semibold tracking-tight leading-none">{studentCount}</div>
            <div className="mt-1.5 text-xs text-[var(--muted)]">active</div>
          </BentoCard>
          )}
        </div>
        )}

        {/* ROW 1b: money out — same grid template as row 1 so columns align */}
        {visible.expenses && (
        <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-4">
          <BentoCard href={spentHref}>
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
              Spent this month
            </div>
            <div className="mt-2 text-[34px] font-semibold tracking-tight leading-none">
              {formatRM(spentThisMonth)}
            </div>
            <div className="mt-1.5 text-xs text-[var(--muted)]">
              {spendCount} expense{spendCount === 1 ? "" : "s"} this month
            </div>
          </BentoCard>

          {visible.invoicing && (
          <BentoCard>
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Billed less expenses</div>
            <div
              className="mt-2 text-[28px] font-semibold tracking-tight leading-none"
              style={{ color: netThisMonth < 0 ? "var(--danger)" : "var(--success)" }}
            >
              {formatRM(netThisMonth)}
            </div>
            <div className="mt-1.5 text-xs text-[var(--muted)]">Comparison only · not a cash P&amp;L</div>
          </BentoCard>
          )}

          <BentoCard href={topCostHref}>
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Biggest cost</div>
            <div className="mt-2 text-[28px] font-semibold tracking-tight leading-none">
              {topCost ? formatRM(topCost[1]) : formatRM(0)}
            </div>
            <div className="mt-1.5 text-xs text-[var(--muted)] truncate">
              {topCost ? topCost[0] : "Nothing recorded yet"}
            </div>
          </BentoCard>
        </div>
        )}

        {/* ROW 1c: outreach pipeline — independent date range */}
        {visible.outreach && (
        <BentoCard className="min-h-[120px]">
          <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
                Outreach{outreachFiltered ? " (selected range)" : " (all time)"}
              </div>
              <Link href="/outreach" className="text-xs text-[var(--brand-dark)] hover:underline">
                View all →
              </Link>
            </div>
            <Suspense>
              <OutreachStatsFilter from={ofrom ?? ""} to={oto ?? ""} />
            </Suspense>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Outreach</div>
              <div className="mt-2 text-xl sm:text-[28px] font-semibold tracking-tight leading-none">{outreachTotal}</div>
              <div className="mt-1.5 text-xs text-[var(--muted)]">prospects contacted</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Appointment Done</div>
              <div className="mt-2 text-xl sm:text-[28px] font-semibold tracking-tight leading-none">{outreachAppointments}</div>
              <div className="mt-1.5 text-xs text-[var(--muted)]">appointments completed</div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">Converted</div>
              <div className="mt-2 text-xl sm:text-[28px] font-semibold tracking-tight leading-none text-[var(--success)]">{outreachConverted}</div>
              <div className="mt-1.5 text-xs text-[var(--muted)]">converted leads</div>
            </div>
          </div>
        </BentoCard>
        )}

        {/* ROW 2: New Invoice CTA (1/4) · Recent Activity (3/4) */}
        {visible.invoicing && (
        <div className={`grid grid-cols-1 ${allowed("invoice.create") ? "md:grid-cols-[1fr_3fr]" : ""} gap-4`}>
          {/* + New Invoice CTA */}
          {allowed("invoice.create") && (
          <Link
            href="/invoices/new"
            className="rounded-2xl bg-[var(--brand)] hover:bg-[var(--brand-dark)] text-white p-5 transition flex flex-col justify-between min-h-[160px]"
          >
            <div className="text-[11px] uppercase tracking-wider opacity-80 font-medium">Quick action</div>
            <div>
              <div className="text-[20px] font-semibold leading-tight">+ New Invoice</div>
              <div className="text-xs opacity-80 mt-1">Create for one or many students</div>
            </div>
          </Link>

          )}

          {/* Recent activity */}
          <BentoCard className="min-h-[160px]">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
              Recent activity
            </div>
            <Link href="/invoices" className="text-xs text-[var(--brand-dark)] hover:underline">
              View all →
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="text-sm text-[var(--muted)] py-4">
              No invoices yet.{allowed("invoice.create") && <>{" "}
              <Link href="/invoices/new" className="text-[var(--brand-dark)] underline">
                Create your first
              </Link>
              .</>}
            </div>
          ) : (
            <ul className="divide-y divide-border -mx-1">
              {recent.map((inv) => {
                const total = inv.items.reduce((s, it) => s + it.amount, 0);
                const isPaid = inv.status === "PAID";
                return (
                  <li key={inv.id}>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="flex items-center justify-between gap-3 px-1 py-2.5 rounded hover:bg-[var(--surface-soft)] transition"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-3">
                        <span
                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                            isPaid ? "bg-[var(--success)]" : "bg-[var(--warning)]"
                          }`}
                        />
                        <span className="font-medium text-sm truncate">{inv.student.name}</span>
                        <span className="text-xs text-[var(--muted-soft)] font-mono">
                          #{inv.number}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--muted)] shrink-0">
                        {formatDateShort(inv.issueDate)}
                      </div>
                      <div className="text-sm font-medium tabular-nums shrink-0 w-20 text-right">
                        {formatRM(total)}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </BentoCard>
        </div>
        )}{/* end row 2 grid */}

        {/* ROW 3: Needs Attention — full width */}
        {visible.invoicing && (
        <BentoCard>
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="text-[11px] uppercase tracking-wider text-[var(--muted-soft)] font-medium">
                Needs attention
              </div>
              {attention.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--warning)]/15 text-[var(--warning)] font-medium">
                  {attention.length}
                </span>
              )}
            </div>
            {attention.length > 0 && (
              <Link href="/invoices?status=sent" className="text-xs text-[var(--brand-dark)] hover:underline">
                View unpaid →
              </Link>
            )}
          </div>
          {attention.length === 0 ? (
            <div className="text-sm text-[var(--muted)] py-4">
              ✓ No sent invoices due within {org.attentionDays} days. You&apos;re on track.
            </div>
          ) : (
            <ul className="divide-y divide-border -mx-1">
              {attention.map((inv) => {
                const total = invoiceBalance(inv).due;
                const due = new Date(inv.dueDate!);
                const diffDays = Math.ceil((+due - +now) / (1000 * 60 * 60 * 24));
                const isOverdue = diffDays < 0;
                const dueLabel = isOverdue
                  ? `${Math.abs(diffDays)}d overdue`
                  : diffDays === 0
                  ? "due today"
                  : `due in ${diffDays}d`;
                return (
                  <li key={inv.id}>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="flex items-center justify-between gap-3 px-1 py-2.5 rounded hover:bg-[var(--surface-soft)] transition"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-3">
                        <span className="text-xs text-[var(--muted-soft)] font-mono w-14 shrink-0">
                          #{inv.number}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{inv.student.name}</div>
                          <div className="text-xs text-[var(--muted-soft)] truncate">
                            {inv.student.parentName}
                          </div>
                        </div>
                      </div>
                      <div className={`text-xs shrink-0 font-medium ${isOverdue ? "text-[var(--danger)]" : "text-[var(--warning)]"}`}>
                        {dueLabel}
                      </div>
                      <div className="text-sm font-medium tabular-nums shrink-0 w-24 text-right">
                        {formatRM(total)}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </BentoCard>
        )}

      </div>{/* end space-y-4 */}
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}

function BentoCard({
  children,
  className = "",
  href,
}: {
  children: React.ReactNode;
  className?: string;
  href?: string;
}) {
  const base =
    "rounded-2xl bg-[var(--surface)] border border-border p-5 transition";
  const interactive = href ? " hover:border-border-strong hover:shadow-sm cursor-pointer" : "";
  if (href) {
    return (
      <Link href={href} className={`${base}${interactive} block ${className}`}>
        {children}
      </Link>
    );
  }
  return <div className={`${base} ${className}`}>{children}</div>;
}

function Sparkline({ data }: { data: number[] }) {
  if (data.length === 0 || data.every((d) => d === 0)) {
    return null;
  }
  const max = Math.max(...data, 1);
  const w = 110;
  const h = 44;
  const step = w / (data.length - 1 || 1);
  const points = data
    .map((v, i) => `${i * step},${h - (v / max) * (h - 4) - 2}`)
    .join(" ");
  // Area fill (close path to baseline)
  const area = `M0,${h} L${points.split(" ").join(" L")} L${w},${h} Z`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0">
      <path d={area} fill="var(--brand)" opacity="0.12" />
      <polyline
        points={points}
        fill="none"
        stroke="var(--brand)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
