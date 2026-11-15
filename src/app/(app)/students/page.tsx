import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { ExportButton } from "@/components/ExportButton";
import { requireUser, hasPermission } from "@/lib/auth";
import { pageNumber } from "@/lib/date-range";
import { studentBillingScope } from "@/lib/billing-access";
import { currentMonth, invoiceBalance, roundMoney } from "@/lib/teacher-calculation";
import { formatRM } from "@/lib/format";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { similarNameWhere, parseStudentFilters, studentWhere, studentFilterQuery, hasStudentFilters, FILTER_KEYS, FORMER_STATUSES, NEWLY_ADDED_DAYS, newlyAddedSince, newlyAddedLabel } from "@/lib/student-filters";
import { STUDENT_STATUSES, STATUS_LABELS, MARKETING_LABELS, MARKETING_STATUSES } from "@/lib/student-lifecycle";
import { StatusPill } from "@/components/students/StudentLifecycle";
import { PhoneFilters } from "@/components/PhoneFilters";

const PER_PAGE = 25;

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  const staff = user.role !== "TEACHER";
  const [canExport, canCreate, canImport] = await Promise.all([hasPermission(user, "data.export"), hasPermission(user, "student.create"), hasPermission(user, "student.import")]);
  const sp = await searchParams;
  const view = sp.view === "families" ? "families" : "students";
  const filters = parseStudentFilters(sp);
  const currentPage = pageNumber(sp.page);
  const month = currentMonth();
  const scope = await studentBillingScope(user);
  const where = { AND: [studentWhere(filters, month), scope] };

  const [statusCounts, addedCount, pendingRegistrations, subjects, teachers, levels] = await Promise.all([
    prisma.student.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    prisma.student.count({ where: { AND: [scope, { createdAt: { gte: newlyAddedSince() } }] } }),
    staff && canCreate ? prisma.registrationRequest.count({ where: { status: "PENDING" } }) : 0,
    prisma.subject.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    staff ? prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : Promise.resolve([]),
    prisma.feePlan.findMany({ distinct: ["level"], select: { level: true }, orderBy: { level: "asc" } }),
  ]);
  const countOf = (s: string) => statusCounts.find(c => c.status === s)?._count._all ?? 0;
  // Only statuses in use get a tile; former statuses share one, with the detail under "More filters".
  const former = FORMER_STATUSES.reduce((n, s) => n + countOf(s), 0);
  const statusTiles = [
    { key: "", label: "All", count: statusCounts.reduce((s, c) => s + c._count._all, 0) },
    { key: "current", label: "Current", count: countOf("NEW") + countOf("ACTIVE") },
    ...(countOf("NEW") ? [{ key: "NEW", label: "New", count: countOf("NEW") }] : []),
    ...(countOf("TEMPORARY_STOP") ? [{ key: "TEMPORARY_STOP", label: "Temporary stop", count: countOf("TEMPORARY_STOP") }] : []),
    ...(former ? [{ key: "former", label: "Former", count: former }] : []),
    ...(countOf("NEVER_ATTENDED") ? [{ key: "NEVER_ATTENDED", label: "Never attended", count: countOf("NEVER_ATTENDED") }] : []),
  ];
  const canAccounts = staff && await hasPermission(user, "account.manage");
  const totalAll = statusCounts.reduce((s, c) => s + c._count._all, 0);
  const exportQuery = studentFilterQuery(filters, { view: view === "families" ? "families" : "" }).toString();
  const href = (extra: Record<string, string>) => `/students?${studentFilterQuery(filters, { view: view === "families" ? "families" : "", ...extra })}`;

  return <>
    <PageHeader wide title="Students"
      subtitle={`${countOf("NEW") + countOf("ACTIVE")} current students · ${totalAll} on record, including former students`}
      actions={<div className="flex flex-wrap gap-2">
        {canCreate && staff && <Link href="/students/registrations" className="ops-button-secondary">Online registrations{pendingRegistrations ? ` · ${pendingRegistrations}` : ""}</Link>}
        {canImport && staff && <Link href="/students/import" className="ops-button-secondary">Import from Excel</Link>}
        {canCreate && <Link href="/students/new" className="ops-button-primary">+ Add student</Link>}
      </div>} />
    <div className="ops-page space-y-5">
      {pendingRegistrations > 0 && <div className="ops-banner" data-tone="info">
        <span className="ops-pill" data-tone="info">Online registration</span>
        <span className="text-sm" style={{ flex: "1 1 14rem" }}>{pendingRegistrations} {pendingRegistrations === 1 ? "registration from a parent is" : "registrations from parents are"} waiting for you to approve or decline.</span>
        <Link className="ops-button-primary" href="/students/registrations">Review</Link>
      </div>}
      <nav className="ops-status-strip" aria-label="Filter by status">
        {statusTiles.map(t => <Link key={t.key || "all"} href={`/students?${studentFilterQuery({ ...filters, status: t.key, added: "" }, { view: view === "families" ? "families" : "" })}`} aria-current={filters.status === t.key && !filters.added ? "true" : undefined}><span>{t.label}</span><strong>{t.count}</strong></Link>)}
        {addedCount > 0 && <Link href={`/students?${studentFilterQuery({ ...filters, status: "", added: "week" }, { view: view === "families" ? "families" : "" })}`} aria-current={filters.added ? "true" : undefined} data-new><span title={`Added in the last ${NEWLY_ADDED_DAYS} days`}>Just added</span><strong>{addedCount}</strong></Link>}
      </nav>

      <PhoneFilters active={FILTER_KEYS.filter(k => filters[k]).length}>
      <AutoSubmitForm className="ops-card p-4 space-y-3">
        {view === "families" && <input type="hidden" name="view" value="families" />}
        {filters.added && <input type="hidden" name="added" value="week" />}
        <div className="ops-filter-row">
          <label className="ops-label ops-filter-search">Search<span className="flex gap-2"><input className="ops-field" type="search" name="q" defaultValue={filters.q} placeholder="Name, code, parent, mobile or school" /><button className="ops-button-secondary">Search</button></span></label>
          <label className="ops-label">Standard / form<select className="ops-field" name="level" defaultValue={filters.level}><option value="">All</option>{levels.map(l => <option key={l.level}>{l.level}</option>)}</select></label>
          <label className="ops-label">Subject<select className="ops-field" name="subjectId" defaultValue={filters.subjectId}><option value="">All subjects</option><option value="none">No subjects yet</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {staff && <label className="ops-label">Teacher<select className="ops-field" name="teacherId" defaultValue={filters.teacherId}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
        </div>
        <details open={Boolean(filters.birthYear || filters.marketing || (filters.status && !statusTiles.some(t => t.key === filters.status)))}>
          <summary className="ops-link cursor-pointer text-sm">More filters</summary>
          <div className="ops-filter-row pt-3">
            <label className="ops-label">Birth year<input className="ops-field" name="birthYear" inputMode="numeric" placeholder="e.g. 2013" defaultValue={filters.birthYear} /></label>
            <label className="ops-label">Status<select className="ops-field" name="status" defaultValue={filters.status}><option value="">Any status</option><option value="current">Current (new or active)</option><option value="former">Former (any)</option>{STUDENT_STATUSES.map(st => <option key={st} value={st}>{st === "NEVER_ATTENDED" ? "Never attended" : STATUS_LABELS[st]}</option>)}</select></label>
            {staff && <label className="ops-label">Marketing<select className="ops-field" name="marketing" defaultValue={filters.marketing}><option value="">Any permission</option>{MARKETING_STATUSES.map(m => <option key={m} value={m}>{MARKETING_LABELS[m]}</option>)}</select></label>}
          </div>
        </details>
        {hasStudentFilters(filters) && <div><Link className="ops-button-secondary" href={view === "families" ? "/students?view=families" : "/students"}>Clear filters</Link></div>}
      </AutoSubmitForm>
      </PhoneFilters>
      {/* The list view and export stay visible on phones, outside the folded filters. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="ops-tabs" aria-label="Student views">
          <Link className="ops-tab" aria-current={view === "students" ? "page" : undefined} href={`/students?${studentFilterQuery(filters)}`}>Students</Link>
          <Link className="ops-tab" aria-current={view === "families" ? "page" : undefined} href={`/students?${studentFilterQuery(filters, { view: "families" })}`}>Parents & families</Link>
        </nav>
        {canExport && <ExportButton href={`/api/students/export${exportQuery ? `?${exportQuery}` : ""}`} />}
      </div>

      {view === "students" ? <StudentRows where={where} page={currentPage} month={month} href={href} filtered={hasStudentFilters(filters)} canCreate={canCreate} showBalance={canAccounts} newestFirst={Boolean(filters.added)} similar={similarNameWhere(filters.q) ? { AND: [similarNameWhere(filters.q)!, scope] } : null} searched={filters.q} />
        : <FamilyRows where={where} page={currentPage} href={href} />}
    </div>
  </>;
}

type Where = Parameters<typeof prisma.student.findMany>[0] extends infer A ? A extends { where?: infer W } ? W : never : never;

async function StudentRows({ where, page, month, href, filtered, canCreate, showBalance, newestFirst, similar, searched }: { where: Where; page: number; month: string; href: (e: Record<string, string>) => string; filtered: boolean; canCreate: boolean; showBalance: boolean; newestFirst: boolean; similar: Where | null; searched: string }) {
  const [students, total] = await prisma.$transaction([
    prisma.student.findMany({
      where, orderBy: newestFirst ? [{ createdAt: "desc" }, { name: "asc" }] : [{ active: "desc" }, { name: "asc" }], skip: (page - 1) * PER_PAGE, take: PER_PAGE,
      select: { id: true, name: true, chineseName: true, studentCode: true, birthYear: true, schoolLevel: true, parentName: true, parentPhone: true, status: true, createdAt: true,
        enrollments: { where: { startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] }, select: { feePlan: { select: { level: true, subject: { select: { name: true } } } } } } },
    }),
    prisma.student.count({ where }),
  ]);
  // Balance on this page only: unpaid issued invoices less unused credit.
  const ids = students.map(s => s.id);
  const [open, paid] = showBalance ? await Promise.all([
    prisma.invoice.findMany({ where: { studentId: { in: ids }, status: "SENT" }, select: { studentId: true, status: true, items: { select: { amount: true } }, allocations: { select: { amount: true } } } }),
    prisma.studentPayment.findMany({ where: { studentId: { in: ids } }, select: { studentId: true, amount: true, allocations: { select: { amount: true } } } }),
  ]) : [[], []];
  const balance = new Map<string, number>();
  for (const i of open) balance.set(i.studentId, roundMoney((balance.get(i.studentId) ?? 0) + invoiceBalance(i).due));
  for (const p of paid) balance.set(p.studentId, roundMoney((balance.get(p.studentId) ?? 0) - Math.max(0, p.amount - p.allocations.reduce((s, a) => s + a.amount, 0))));
  if (!students.length && filtered) {
    // A name spelt a little differently finds nobody; offer the closest names instead of a dead end.
    const close = similar ? await prisma.student.findMany({ where: similar, orderBy: { name: "asc" }, take: 8, select: { id: true, name: true, studentCode: true, parentName: true } }) : [];
    return <div className="ops-card p-5 space-y-3 text-sm">
      <p>{searched ? <>No student matches “{searched}”{close.length ? "." : ". Check the spelling, or try just one word of the name, the student ID or the parent’s mobile."}</> : "No students match these filters."}</p>
      {close.length > 0 && <><p className="ops-note">Similar names:</p>
        <ul className="space-y-1">{close.map(s => <li key={s.id}><Link className="ops-link font-medium" href={`/students/${s.id}`}>{s.name}</Link><span className="ops-note"> · {[s.studentCode, s.parentName].filter(Boolean).join(" · ")}</span></li>)}</ul></>}
    </div>;
  }
  if (!students.length) return <div className="ops-card ops-empty text-sm">{filtered ? "No students match these filters." : <>No students yet.{canCreate && <> <Link href="/students/new" className="ops-link">Add your first one</Link>.</>}</>}</div>;
  return <>
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">{total.toLocaleString("en-MY")} student{total === 1 ? "" : "s"}<span className="ops-note">Page {page} of {Math.max(1, Math.ceil(total / PER_PAGE))}</span></h2>
      <div className="ops-roster-head" data-balance={showBalance || undefined} aria-hidden><span>Student</span><span>Level</span><span>Parent</span><span>Current subjects</span>{showBalance && <span className="text-right">Balance</span>}<span>Status</span></div>
      <ul className="divide-y divide-border">{students.map(s => {
        const subjects = [...new Set(s.enrollments.map(e => e.feePlan.subject.name))];
        const level = s.schoolLevel || [...new Set(s.enrollments.map(e => e.feePlan.level))].join(", ");
        const added = newlyAddedLabel(s.createdAt);
        return <li key={s.id}><Link href={`/students/${s.id}`} className="ops-roster-row" data-balance={showBalance || undefined} data-new={added ? "" : undefined}>
          <div className="r-student flex min-w-0 items-center gap-3"><span className="ops-avatar" aria-hidden>{s.name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.name}</span><span className="flex min-w-0 items-center gap-2 text-xs text-muted"><span className="truncate">{[s.studentCode, s.chineseName].filter(Boolean).join(" · ")}</span>{added && <span className="ops-new-tag">{added}</span>}</span></span></div>
          <div className="r-born text-sm">{level || <span className="text-muted">No level</span>}{s.birthYear && <span className="block text-xs text-muted">Born {s.birthYear}</span>}</div>
          <div className="r-parent min-w-0 text-sm"><span className="block truncate">{s.parentName}</span><span className="block text-xs text-muted">{s.parentPhone}</span></div>
          <div className="r-subjects min-w-0 text-xs text-muted">{subjects.length ? <span className="line-clamp-2">{subjects.join(" · ")}</span> : "No current subjects"}</div>
          {showBalance && <div className="r-balance text-sm tabular-nums">{(balance.get(s.id) ?? 0) > 0 ? <span className="text-[var(--calendar-red)] font-semibold">Owes {formatRM(balance.get(s.id)!)}</span> : (balance.get(s.id) ?? 0) < 0 ? <span className="text-success">{formatRM(-balance.get(s.id)!)} credit</span> : <span className="text-muted">—</span>}</div>}
          <div className="r-status"><StatusPill status={s.status} /></div>
        </Link></li>;
      })}</ul>
    </section>
    <Pagination page={page} totalPages={Math.ceil(total / PER_PAGE)} makeHref={p => href(p > 1 ? { page: String(p) } : {})} />
  </>;
}

async function FamilyRows({ where, page, href }: { where: Where; page: number; href: (e: Record<string, string>) => string }) {
  const students = await prisma.student.findMany({ where, orderBy: [{ parentName: "asc" }, { birthYear: "asc" }], take: 5000,
    select: { id: true, name: true, studentCode: true, birthYear: true, schoolLevel: true, status: true, parentName: true, parentPhone: true, parentEmail: true, phoneKey: true, marketingStatus: true } });
  const families = [...students.reduce((map, s) => map.set(s.phoneKey || s.id, [...(map.get(s.phoneKey || s.id) ?? []), s]), new Map<string, typeof students>()).values()];
  const pages = Math.ceil(families.length / PER_PAGE);
  const shown = families.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  if (!shown.length) return <div className="ops-card ops-empty text-sm">No families match these filters.</div>;
  return <>
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">{families.length.toLocaleString("en-MY")} famil{families.length === 1 ? "y" : "ies"}<span className="ops-note">Grouped by parent mobile · only children matching the filters are listed</span></h2>
      <ul className="divide-y divide-border">{shown.map(kids => { const p = kids[0]; return <li key={p.phoneKey || p.id} className="ops-family-row">
        <div className="min-w-0"><p className="text-sm font-medium">{p.parentName}</p><p className="text-xs text-muted">{p.parentPhone}{p.parentEmail ? ` · ${p.parentEmail}` : ""}</p>
          <p className="mt-1 text-xs text-muted">{MARKETING_LABELS[p.marketingStatus as keyof typeof MARKETING_LABELS] ?? ""}</p></div>
        <ul className="min-w-0 space-y-2">{kids.map(k => <li key={k.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Link className="ops-link font-medium" href={`/students/${k.id}`}>{k.name}</Link>
          <span className="text-xs text-muted tabular-nums">{k.birthYear ? `Born ${k.birthYear}` : "Birth year not recorded"}{k.schoolLevel ? ` · ${k.schoolLevel}` : ""}</span>
          <StatusPill status={k.status} /></li>)}</ul>
      </li>; })}</ul>
    </section>
    <Pagination page={page} totalPages={pages} makeHref={p => href(p > 1 ? { page: String(p) } : {})} />
  </>;
}
