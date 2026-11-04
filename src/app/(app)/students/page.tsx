import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { Pagination } from "@/components/Pagination";
import { ExportButton } from "@/components/ExportButton";
import { requireUser, hasPermission } from "@/lib/auth";
import { pageNumber } from "@/lib/date-range";
import { studentBillingScope } from "@/lib/billing-access";
import { currentMonth } from "@/lib/teacher-calculation";
import { parseStudentFilters, studentWhere, studentFilterQuery, hasStudentFilters } from "@/lib/student-filters";
import { STUDENT_STATUSES, STATUS_LABELS, MARKETING_LABELS, MARKETING_STATUSES } from "@/lib/student-lifecycle";
import { StatusPill } from "@/components/students/StudentLifecycle";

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

  const [statusCounts, subjects, teachers, levels] = await Promise.all([
    prisma.student.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
    prisma.subject.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    staff ? prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : Promise.resolve([]),
    prisma.feePlan.findMany({ distinct: ["level"], select: { level: true }, orderBy: { level: "asc" } }),
  ]);
  const countOf = (s: string) => statusCounts.find(c => c.status === s)?._count._all ?? 0;
  const totalAll = statusCounts.reduce((s, c) => s + c._count._all, 0);
  const exportQuery = studentFilterQuery(filters, { view: view === "families" ? "families" : "" }).toString();
  const href = (extra: Record<string, string>) => `/students?${studentFilterQuery(filters, { view: view === "families" ? "families" : "", ...extra })}`;

  return <>
    <PageHeader wide title="Students"
      subtitle={`${countOf("NEW") + countOf("ACTIVE")} current · ${totalAll} on record. Records are kept permanently, including former students.`}
      actions={<div className="flex flex-wrap gap-2">
        {canImport && staff && <Link href="/students/import" className="ops-button-secondary">Import from Excel</Link>}
        {canCreate && <Link href="/students/new" className="ops-button-primary">+ Add student</Link>}
      </div>} />
    <div className="ops-page space-y-5">
      <nav className="ops-status-strip" aria-label="Filter by status">
        <Link href={`/students?${studentFilterQuery({ ...filters, status: "" }, { view: view === "families" ? "families" : "" })}`} aria-current={!filters.status ? "true" : undefined}><span>All</span><strong>{totalAll}</strong></Link>
        <Link href={`/students?${studentFilterQuery({ ...filters, status: "current" }, { view: view === "families" ? "families" : "" })}`} aria-current={filters.status === "current" ? "true" : undefined}><span>Current</span><strong>{countOf("NEW") + countOf("ACTIVE")}</strong></Link>
        {STUDENT_STATUSES.map(s => <Link key={s} href={`/students?${studentFilterQuery({ ...filters, status: s }, { view: view === "families" ? "families" : "" })}`} aria-current={filters.status === s ? "true" : undefined}><span>{s === "NEVER_ATTENDED" ? "Never attended" : STATUS_LABELS[s]}</span><strong>{countOf(s)}</strong></Link>)}
      </nav>

      <form method="get" className="ops-card p-4 space-y-3">
        {view === "families" && <input type="hidden" name="view" value="families" />}
        {filters.status && <input type="hidden" name="status" value={filters.status} />}
        <div className="ops-filter-row">
          <label className="ops-label ops-filter-search">Search<input className="ops-field" name="q" defaultValue={filters.q} placeholder="Name, code, parent, mobile or school" /></label>
          <label className="ops-label">Birth year<input className="ops-field" name="birthYear" inputMode="numeric" placeholder="e.g. 2013" defaultValue={filters.birthYear} /></label>
          <label className="ops-label">Standard / form<select className="ops-field" name="level" defaultValue={filters.level}><option value="">All</option>{levels.map(l => <option key={l.level}>{l.level}</option>)}</select></label>
          <label className="ops-label">Subject<select className="ops-field" name="subjectId" defaultValue={filters.subjectId}><option value="">All subjects</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {staff && <label className="ops-label">Teacher<select className="ops-field" name="teacherId" defaultValue={filters.teacherId}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
          {staff && <label className="ops-label">Marketing<select className="ops-field" name="marketing" defaultValue={filters.marketing}><option value="">Any permission</option>{MARKETING_STATUSES.map(m => <option key={m} value={m}>{MARKETING_LABELS[m]}</option>)}</select></label>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav className="ops-tabs" aria-label="Student views">
            <Link className="ops-tab" aria-current={view === "students" ? "page" : undefined} href={`/students?${studentFilterQuery(filters)}`}>Students</Link>
            <Link className="ops-tab" aria-current={view === "families" ? "page" : undefined} href={`/students?${studentFilterQuery(filters, { view: "families" })}`}>Parents & families</Link>
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            {hasStudentFilters(filters) && <Link className="ops-button-secondary" href={view === "families" ? "/students?view=families" : "/students"}>Clear filters</Link>}
            <button className="ops-button-primary">Apply filters</button>
            {canExport && <ExportButton href={`/api/students/export${exportQuery ? `?${exportQuery}` : ""}`} />}
          </div>
        </div>
      </form>

      {view === "students" ? <StudentRows where={where} page={currentPage} month={month} href={href} filtered={hasStudentFilters(filters)} canCreate={canCreate} />
        : <FamilyRows where={where} page={currentPage} href={href} />}
    </div>
  </>;
}

type Where = Parameters<typeof prisma.student.findMany>[0] extends infer A ? A extends { where?: infer W } ? W : never : never;

async function StudentRows({ where, page, month, href, filtered, canCreate }: { where: Where; page: number; month: string; href: (e: Record<string, string>) => string; filtered: boolean; canCreate: boolean }) {
  const [students, total] = await prisma.$transaction([
    prisma.student.findMany({
      where, orderBy: [{ active: "desc" }, { name: "asc" }], skip: (page - 1) * PER_PAGE, take: PER_PAGE,
      select: { id: true, name: true, chineseName: true, studentCode: true, birthYear: true, schoolLevel: true, parentName: true, parentPhone: true, status: true,
        enrollments: { where: { startMonth: { lte: month }, OR: [{ endMonth: null }, { endMonth: { gt: month } }] }, select: { feePlan: { select: { level: true, subject: { select: { name: true } } } } } } },
    }),
    prisma.student.count({ where }),
  ]);
  if (!students.length) return <div className="ops-card ops-empty text-sm">{filtered ? "No students match these filters." : <>No students yet.{canCreate && <> <Link href="/students/new" className="ops-link">Add your first one</Link>.</>}</>}</div>;
  return <>
    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">{total.toLocaleString("en-MY")} student{total === 1 ? "" : "s"}<span className="ops-note">Page {page} of {Math.max(1, Math.ceil(total / PER_PAGE))}</span></h2>
      <div className="ops-roster-head" aria-hidden><span>Student</span><span>Born · level</span><span>Parent</span><span>Current subjects</span><span>Status</span></div>
      <ul className="divide-y divide-border">{students.map(s => {
        const subjects = [...new Set(s.enrollments.map(e => e.feePlan.subject.name))];
        const level = s.schoolLevel || [...new Set(s.enrollments.map(e => e.feePlan.level))].join(", ");
        return <li key={s.id}><Link href={`/students/${s.id}`} className="ops-roster-row">
          <div className="r-student flex min-w-0 items-center gap-3"><span className="ops-avatar" aria-hidden>{s.name.charAt(0).toUpperCase()}</span>
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{s.name}</span><span className="block truncate text-xs text-muted">{[s.studentCode, s.chineseName].filter(Boolean).join(" · ")}</span></span></div>
          <div className="r-born text-sm">{s.birthYear ? <><span className="ops-roster-label">Born </span>{s.birthYear}</> : <span className="text-muted">Birth year —</span>}<span className="block text-xs text-muted">{level || "No level"}</span></div>
          <div className="r-parent min-w-0 text-sm"><span className="block truncate">{s.parentName}</span><span className="block text-xs text-muted">{s.parentPhone}</span></div>
          <div className="r-subjects min-w-0 text-xs text-muted">{subjects.length ? <span className="line-clamp-2">{subjects.join(" · ")}</span> : "No current subjects"}</div>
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
