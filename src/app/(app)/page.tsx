import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPermissionsForUser, requireUser } from "@/lib/auth";
import { formatRM, formatDateShort, formatBillingMonth, statusLabel } from "@/lib/format";
import { getOrgSettingsWithoutLogo } from "@/lib/org";
import { parseDateRange } from "@/lib/date-range";
import { FEATURES } from "@/config/features";
import { PageHeader } from "@/components/PageHeader";
import { OutreachStatsFilter } from "./OutreachStatsFilter";
import { currentMonth, currentDate, invoiceBalance } from "@/lib/teacher-calculation";
import { unreadRemarks } from "@/lib/remarks";
import { NewRemarksCard } from "@/components/students/NewRemarksCard";
import { todayWorkspaceLinks, todayMonthRange, todayDueLabel, type TodayTask } from "@/lib/today-navigation";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ ofrom?: string; oto?: string }> }) {
  const user = await requireUser();
  const month = currentMonth(), today = currentDate();
  const monthLabel = formatBillingMonth(month, `${today}T12:00:00+08:00`);
  const dateLabel = new Intl.DateTimeFormat("en-MY", { timeZone: "Asia/Kuala_Lumpur", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${today}T12:00:00+08:00`));
  const keys = user.role === "OWNER" ? [] : await getPermissionsForUser(user);
  // Resolve own identity and return before any centre-wide reader, including org.
  if (user.role === "TEACHER") {
    const profile = FEATURES.teachers ? await prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true, name: true, teacherCode: true } }) : null;
    const tasks = todayWorkspaceLinks({ role: user.role, keys, features: FEATURES, ownTeacherId: profile?.id, month });
    const remarks = FEATURES.students ? await unreadRemarks(user) : null;
    return <><PageHeader wide title="Today" subtitle={`${dateLabel} · Your workspace${profile?.teacherCode ? ` · Teacher ID ${profile.teacherCode}` : ""}`} />
      <div className="ops-page space-y-6">{remarks && <NewRemarksCard teacher remarks={remarks.latest} />}<TaskList tasks={tasks} monthLabel={monthLabel} />
        {!profile && FEATURES.teachers && <p className="ops-note">Ask an administrator to finish linking your teacher profile for teaching and pay access.</p>}
      </div></>;
  }

  // Front-desk staff start at the Counter; others on a workspace's "To settle" page.
  if (FEATURES.studentAccounts && (user.role === "OWNER" || keys.includes("account.manage"))) redirect("/counter");
  if (FEATURES.students) redirect("/students/to-settle");
  if (FEATURES.teachers && (user.role === "OWNER" || keys.includes("teacher.view"))) redirect("/teachers/to-settle");

  const { ofrom, oto } = await searchParams;
  const allowed = (key: string) => user.role === "OWNER" || keys.includes(key);
  const visible = { invoicing: FEATURES.invoicing, students: FEATURES.students, expenses: FEATURES.expenses, outreach: FEATURES.outreach && allowed("outreach.view") };
  const tasks = todayWorkspaceLinks({ role: user.role, keys, features: FEATURES, month });
  const range = todayMonthRange(month), monthDates = parseDateRange(range.from, range.to);
  const org = await getOrgSettingsWithoutLogo();
  const now = new Date();
  const windowEnd = new Date(+now + org.attentionDays * 86_400_000);
  const outreachDates = parseDateRange(ofrom, oto);

  const [studentCount, issued, recent, unpaid, attention, spend, outreach] = await Promise.all([
    visible.students ? prisma.student.count({ where: { active: true } }) : Promise.resolve(0),
    visible.invoicing ? prisma.invoice.findMany({ where: { issueDate: monthDates, status: { in: ["SENT", "PAID"] } }, select: { items: { select: { amount: true } } } }) : Promise.resolve([]),
    visible.invoicing ? prisma.invoice.findMany({ take: 6, orderBy: { createdAt: "desc" }, select: { id: true, number: true, status: true, issueDate: true, student: { select: { name: true } }, items: { select: { amount: true } } } }) : Promise.resolve([]),
    visible.invoicing ? prisma.invoice.findMany({ where: { status: "SENT" }, select: { status: true, items: { select: { amount: true } }, allocations: { select: { amount: true } } } }) : Promise.resolve([]),
    visible.invoicing ? prisma.invoice.findMany({ where: { status: "SENT", dueDate: { lte: windowEnd, not: null } }, take: 5, orderBy: { dueDate: "asc" }, select: { id: true, number: true, status: true, dueDate: true, student: { select: { name: true } }, items: { select: { amount: true } }, allocations: { select: { amount: true } } } }) : Promise.resolve([]),
    visible.expenses ? prisma.expense.aggregate({ where: { date: monthDates }, _sum: { amount: true }, _count: true }) : Promise.resolve({ _sum: { amount: null }, _count: 0 }),
    visible.outreach ? prisma.outreach.findMany({ where: outreachDates ? { date: outreachDates } : undefined, select: { status: true } }) : Promise.resolve([] as { status: string }[]),
  ]);
  const [joinedThisMonth, leftThisMonth, temporaryStops] = visible.students ? await Promise.all([
    prisma.studentStatusEvent.count({ where: { effectiveDate: { gte: `${month}-01`, lte: `${month}-31` }, toStatus: { in: ["NEW", "ACTIVE"] }, OR: [{ fromStatus: null }, { fromStatus: { notIn: ["NEW", "ACTIVE"] } }] } }),
    prisma.studentStatusEvent.count({ where: { effectiveDate: { gte: `${month}-01`, lte: `${month}-31` }, toStatus: { notIn: ["NEW", "ACTIVE", "NEVER_ATTENDED"] }, fromStatus: { in: ["NEW", "ACTIVE"] } } }),
    prisma.student.count({ where: { status: "TEMPORARY_STOP" } }),
  ]) : [0, 0, 0];
  const issuedFees = issued.reduce((sum, inv) => sum + inv.items.reduce((s, item) => s + item.amount, 0), 0);
  const outstanding = unpaid.reduce((sum, inv) => sum + invoiceBalance(inv).due, 0);

  return <><PageHeader wide title="Today" subtitle={dateLabel} />
    <div className="ops-page space-y-6">
      <TaskList tasks={tasks} monthLabel={monthLabel} />
      {visible.invoicing && <section className="ops-card" aria-labelledby="today-due">
        <div className="ops-card-title"><h2 id="today-due">Due invoices</h2><Link className="ops-link text-sm font-normal" href="/invoices?status=sent">All sent invoices</Link></div>
        <p className="px-5 pt-4 text-sm text-muted">Up to 5 sent invoices, overdue or due within {org.attentionDays} days. Amounts show remaining fees.</p>
        {attention.length ? <ul className="divide-y divide-border px-5">{attention.map(inv => {
          const due = todayDueLabel(inv.dueDate!, today);
          return <li key={inv.id}><Link className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 hover:text-[var(--brand-dark)]" href={`/invoices/${inv.id}`}>
            <span className="min-w-0 basis-40 grow"><span className="block break-words text-sm font-medium">{inv.student.name}</span><span className="text-xs text-muted">Invoice #{inv.number} · {formatDateShort(inv.dueDate!)}</span></span>
            <span className={`text-xs ${due.overdue ? "text-[var(--danger)]" : "text-muted"}`}>{due.text}</span>
            <span className="text-sm font-semibold tabular-nums whitespace-nowrap">{formatRM(invoiceBalance(inv).due)}</span>
          </Link></li>;
        })}</ul> : <p className="px-5 py-5 text-sm text-muted">No sent invoices have a due date in this window. Open all sent invoices to review other outstanding fees.</p>}
      </section>}
      {(visible.invoicing || visible.students || visible.expenses) && <section className="ops-card" aria-labelledby="today-summary">
        <h2 className="ops-card-title" id="today-summary">At a glance · {monthLabel}</h2>
        <dl className="divide-y divide-border px-5">
          {visible.invoicing && <><Summary label="Issued fees" basis={`${issued.length} sent or paid invoices · issue dates in ${monthLabel}`} value={formatRM(issuedFees)} />
            <Summary label="Outstanding fees" basis={`${unpaid.length} sent invoices · all periods · after allocations`} value={formatRM(outstanding)} /></>}
          {visible.expenses && <Summary label="Recorded expenses" basis={`${spend._count} expense records · expense dates in ${monthLabel}`} value={formatRM(spend._sum.amount ?? 0)} />}
          {visible.students && <Summary label="Current students" basis={<>New and active records · <Link className="ops-link" href="/students?status=current">open list</Link></>} value={String(studentCount)} />}
          {visible.students && <Summary label="Joined or resumed" basis={`Status changes effective in ${monthLabel}`} value={`+${joinedThisMonth}`} />}
          {visible.students && <Summary label="Left or stopped" basis={<>{temporaryStops} on temporary stop now · <Link className="ops-link" href="/teachers/movement">headcount by teacher</Link></>} value={`−${leftThisMonth}`} />}
        </dl>
      </section>}
      {visible.invoicing && <section className="ops-card" aria-labelledby="today-recent">
        <div className="ops-card-title"><h2 id="today-recent">Recent invoices</h2><Link className="ops-link text-sm font-normal" href="/invoices">All invoices</Link></div>
        <p className="px-5 pt-4 text-sm text-muted">The 6 most recently created documents. Amounts show full invoice fees.</p>
        {recent.length ? <ul className="divide-y divide-border px-5">{recent.map(inv => <li key={inv.id}><Link className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4 hover:text-[var(--brand-dark)]" href={`/invoices/${inv.id}`}>
          <span className="min-w-0 basis-40 grow"><span className="block break-words text-sm font-medium">{inv.student.name}</span><span className="text-xs text-muted">Invoice #{inv.number} · issued {formatDateShort(inv.issueDate)}</span></span>
          <span className="text-xs text-muted">{statusLabel(inv.status)}</span><span className="text-sm font-semibold tabular-nums whitespace-nowrap">{formatRM(inv.items.reduce((sum, item) => sum + item.amount, 0))}</span>
        </Link></li>)}</ul> : <p className="px-5 py-5 text-sm text-muted">No invoices have been created yet. Use your available billing task above to prepare the first one.</p>}
      </section>}
      {visible.outreach && <section className="ops-card p-5 space-y-4" aria-labelledby="today-outreach">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-[15px] font-semibold" id="today-outreach">Outreach · {outreachDates ? "selected range" : "all time"}</h2><Link className="ops-link text-sm" href="/outreach">Open Outreach</Link></div>
        <Suspense><OutreachStatsFilter from={ofrom ?? ""} to={oto ?? ""} /></Suspense>
        <dl className="divide-y divide-border"><Summary label="Outreach" basis="Prospects contacted" value={String(outreach.length)} />
          <Summary label="Appointment Done" basis="Appointments completed" value={String(outreach.filter(r => r.status === "APPOINTMENT_DONE").length)} />
          <Summary label="Converted" basis="Converted leads" value={String(outreach.filter(r => r.status === "CONVERTED").length)} /></dl>
      </section>}
    </div></>;
}

function TaskList({ tasks, monthLabel }: { tasks: TodayTask[]; monthLabel: string }) {
  return <section aria-labelledby="today-tasks"><h2 id="today-tasks" className="text-lg font-semibold">Your tasks · {monthLabel}</h2>
    {tasks.length ? <ul className="mt-3 divide-y divide-border">{tasks.map(task => <li key={task.id}><Link className="group flex min-h-16 items-center justify-between gap-4 rounded-lg py-3 pr-2 hover:bg-[var(--surface-soft)]" href={task.href}>
      <span className="min-w-0"><span className="block text-sm font-semibold group-hover:text-[var(--brand-dark)]">{task.title}</span><span className="mt-1 block text-sm text-muted">{task.description}</span></span>
      <svg aria-hidden="true" className="h-4 w-4 shrink-0 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m9 5 7 7-7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </Link></li>)}</ul> : <p className="mt-3 text-sm text-muted">No task shortcuts are available for your current access. Use the navigation for other available records, or ask an administrator about the access you need.</p>}
  </section>;
}

function Summary({ label, basis, value }: { label: string; basis: React.ReactNode; value: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-4"><dt className="min-w-0 basis-48 grow text-sm font-medium">{label}<span className="mt-1 block text-xs font-normal text-muted">{basis}</span></dt><dd className="text-base font-semibold tabular-nums whitespace-nowrap">{value}</dd></div>;
}
