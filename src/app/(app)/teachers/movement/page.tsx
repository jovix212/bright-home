import Link from "next/link";
import { formatMonthShort } from "@/lib/format";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { PageHeader } from "@/components/PageHeader";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth } from "@/lib/tuition-calculation";
import { movement, movementStudents, classBreakdown, yearMonths, type HeadcountAssignment, type Scope } from "@/lib/headcount";
import { StatusPill } from "@/components/students/StudentLifecycle";

const LISTS = { opening: "At start of month", joined: "New / joined", left: "Left", closing: "Current students" } as const;
type ListKind = keyof typeof LISTS;
const include = { teacher: { select: { name: true } }, enrollment: { select: { id: true, studentId: true, startMonth: true, endMonth: true,
  student: { select: { name: true, studentCode: true, status: true, registeredOn: true } },
  feePlan: { select: { id: true, level: true, subject: { select: { id: true, name: true } } } } } } } as const;

export default async function HeadcountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  requireFeature("teachers");
  const user = await requireUser();
  const sp = await searchParams;
  let teacherId = sp.teacherId ?? "";
  if (user.role === "TEACHER") {
    const own = await prisma.teacher.findUnique({ where: { userId: user.id } });
    if (!own) notFound();
    teacherId = own.id;
  } else if (!(await hasPermission(user, "teacher.view"))) notFound();
  const staff = user.role !== "TEACHER";
  const month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  const subjectId = sp.subjectId ?? "", level = sp.level ?? "";
  const list = (Object.keys(LISTS) as ListKind[]).includes(sp.list as ListKind) ? sp.list as ListKind : null;

  const [teachers, rows, events] = await Promise.all([
    staff ? prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : prisma.teacher.findMany({ where: { id: teacherId }, select: { id: true, name: true } }),
    prisma.teachingAssignment.findMany({ where: teacherId ? { enrollment: { teachingAssignments: { some: { teacherId } } } } : {}, include }),
    prisma.studentStatusEvent.findMany({ where: { effectiveDate: { gte: `${shiftMonth(month, -1)}-01` } }, select: { studentId: true, toStatus: true, effectiveDate: true, reason: true } }),
  ]);
  const all: HeadcountAssignment[] = rows.map(r => ({ ...r, teacherName: r.teacher.name }));
  const teacher = teachers.find(t => t.id === teacherId);
  if (teacherId && !teacher) notFound();

  const href = (extra: Record<string, string>) => {
    const q = new URLSearchParams({ month, ...(teacherId && staff ? { teacherId } : {}), ...(subjectId ? { subjectId } : {}), ...(level ? { level } : {}), ...extra });
    for (const [k, v] of [...q]) if (!v) q.delete(k);
    return `/teachers/movement?${q}#movement-list`;
  };

  return <>
    <PageHeader wide title={teacher ? `${teacher.name} · Student headcount` : "Student headcount"}
      subtitle="Who joined, who left and who is currently with each teacher. Past months keep their own student lists."
      actions={teacher && staff ? <Link prefetch={false} className="ops-button-secondary" href={`/teachers/movement?month=${month}`}>All teachers</Link> : undefined} />
    <div className="ops-page space-y-5">
      <form method="get" className="ops-card p-4">
        <div className="ops-filter-row">
          {staff && <label className="ops-label">Teacher<select className="ops-field" name="teacherId" defaultValue={teacherId}><option value="">All teachers (summary)</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
          <label className="ops-label ops-filter-wide">Month<MonthYearPicker label="Headcount month" name="month" defaultValue={month} required /></label>
          {teacherId && <>
            <label className="ops-label">Subject<select className="ops-field" name="subjectId" defaultValue={subjectId}><option value="">All subjects</option>{[...new Map(all.filter(a => a.teacherId === teacherId).map(a => [a.enrollment.feePlan.subject.id, a.enrollment.feePlan.subject.name])).entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            <label className="ops-label">Form / level<select className="ops-field" name="level" defaultValue={level}><option value="">All levels</option>{[...new Set(all.filter(a => a.teacherId === teacherId).map(a => a.enrollment.feePlan.level))].sort().map(l => <option key={l}>{l}</option>)}</select></label>
          </>}
          <div className="flex items-end"><button className="ops-button-primary w-full">Show headcount</button></div>
        </div>
      </form>
      {teacherId ? <TeacherDetail all={all} events={events} scope={{ teacherId, subjectId: subjectId || undefined, level: level || undefined }} month={month} list={list} href={href} />
        : <AllTeachers all={all} teachers={teachers} month={month} />}
    </div>
  </>;
}

function Num({ value, href, tone }: { value: number; href: string; tone?: "up" | "down" }) {
  const label = value === 0 ? "0" : tone === "up" ? `+${value}` : tone === "down" ? `−${value}` : String(value);
  return value === 0 && tone ? <span className="text-muted tabular-nums">{label}</span>
    : <Link prefetch={false} className={`ops-count-link ${tone === "up" ? "is-up" : tone === "down" ? "is-down" : ""}`} href={href}>{label}</Link>;
}

function AllTeachers({ all, teachers, month }: { all: HeadcountAssignment[]; teachers: { id: string; name: string }[]; month: string }) {
  const rows = teachers.map(t => ({ ...t, ...movement(all, { teacherId: t.id }, month) })).filter(r => r.opening || r.closing);
  const total = rows.reduce((s, r) => ({ opening: s.opening + r.opening, joined: s.joined + r.joined, left: s.left + r.left, closing: s.closing + r.closing }), { opening: 0, joined: 0, left: 0, closing: 0 });
  const link = (teacherId: string, list: string) => `/teachers/movement?${new URLSearchParams({ teacherId, month, list })}#movement-list`;
  return <section className="ops-card overflow-hidden">
    <h2 className="ops-card-title">{formatMonthShort(month)} · all teachers<span className="ops-note">Click any number to see the students. A student with two teachers counts for each.</span></h2>
    <div className="ops-scroll"><table className="ops-table ops-table-numeric ops-table-stack"><thead><tr><th>Teacher</th><th>Start of month</th><th>New</th><th>Left</th><th>End of month</th><th>Net change</th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id}><td><Link prefetch={false} className="ops-link font-medium" href={`/teachers/movement?${new URLSearchParams({ teacherId: r.id, month })}`}>{r.name}</Link></td>
        <td><Num value={r.opening} href={link(r.id, "opening")} /></td><td><Num value={r.joined} tone="up" href={link(r.id, "joined")} /></td>
        <td><Num value={r.left} tone="down" href={link(r.id, "left")} /></td><td><Num value={r.closing} href={link(r.id, "closing")} /></td>
        <td className={r.closing - r.opening > 0 ? "text-success" : r.closing - r.opening < 0 ? "text-danger" : "text-muted"}>{r.closing - r.opening > 0 ? "+" : ""}{r.closing - r.opening}</td></tr>)}
      {!rows.length && <tr><td colSpan={6} className="ops-empty">No teaching assignments in {formatMonthShort(month)} or the month before.</td></tr>}
    </tbody>{rows.length > 0 && <tfoot><tr><th>All teachers</th><th>{total.opening}</th><th>+{total.joined}</th><th>−{total.left}</th><th>{total.closing}</th><th>{total.closing - total.opening > 0 ? "+" : ""}{total.closing - total.opening}</th></tr></tfoot>}</table></div>
  </section>;
}

function TeacherDetail({ all, events, scope, month, list, href }: {
  all: HeadcountAssignment[]; events: { studentId: string; toStatus: string; effectiveDate: string; reason: string | null }[];
  scope: Scope; month: string; list: ListKind | null; href: (extra: Record<string, string>) => string;
}) {
  const m = movement(all, scope, month);
  const months = yearMonths(month).filter(x => x <= currentMonth());
  const trend = months.map(x => movement(all, scope, x));
  const breakdown = classBreakdown(all, scope.teacherId, month).filter(b => (!scope.subjectId || b.subjectId === scope.subjectId) && (!scope.level || b.level === scope.level));
  const students = list ? movementStudents(all, events, scope, month, list) : [];
  const scopeLabel = [breakdown.length === 1 || scope.subjectId ? breakdown[0]?.subject : null, scope.level].filter(Boolean).join(" · ");
  return <>
    <section className="ops-headcount-equation" aria-label={`${month} headcount`}>
      <Link prefetch={false} href={href({ list: "opening" })} aria-current={list === "opening" ? "true" : undefined}><span>Start of {formatMonthShort(month)}</span><strong>{m.opening}</strong></Link>
      <Link prefetch={false} href={href({ list: "joined" })} className={m.joined ? "is-up" : "is-zero"} aria-current={list === "joined" ? "true" : undefined}><span>New</span><strong>+{m.joined}</strong></Link>
      <Link prefetch={false} href={href({ list: "left" })} className={m.left ? "is-down" : "is-zero"} aria-current={list === "left" ? "true" : undefined}><span>Left</span><strong>−{m.left}</strong></Link>
      <Link prefetch={false} href={href({ list: "closing" })} className="is-total" aria-current={list === "closing" ? "true" : undefined}><span>Current students</span><strong>{m.closing}</strong></Link>
    </section>

    {list && <section id="movement-list" className="ops-card overflow-hidden">
      <h2 className="ops-card-title">{LISTS[list]} · {students.length} student{students.length === 1 ? "" : "s"}<span className="ops-note">{formatMonthShort(month)}{scopeLabel ? ` · ${scopeLabel}` : ""} · <Link prefetch={false} className="ops-link" href={href({}).replace("#movement-list", "")}>Close list</Link></span></h2>
      <div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Student</th><th>Subject · form</th><th>{list === "left" ? "Reason / effective date" : list === "joined" ? "How they joined" : "Registered"}</th><th>Status now</th></tr></thead><tbody>
        {students.map(s => <tr key={s.studentId}><td><Link prefetch={false} className="ops-link font-medium" href={`/students/${s.studentId}`}>{s.name}</Link>{s.code && <span className="block ops-note">{s.code}</span>}</td>
          <td>{s.subjects.join(", ")}</td><td>{s.note}{s.returning && <span className="ops-pill ml-2" data-tone="info">Returning</span>}</td><td><StatusPill status={s.status} /></td></tr>)}
        {!students.length && <tr><td colSpan={4} className="ops-empty">No students in this list.</td></tr>}
      </tbody></table></div>
    </section>}

    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">Subject and form breakdown · {formatMonthShort(month)}<span className="ops-note">Teacher → subject → form → students</span></h2>
      <div className="ops-scroll"><table className="ops-table ops-table-numeric ops-text-2 ops-table-stack"><thead><tr><th>Subject</th><th>Form</th><th>Start</th><th>New</th><th>Left</th><th>Current</th></tr></thead><tbody>
        {breakdown.map(b => { const h = (l: string) => href({ subjectId: b.subjectId, level: b.level, list: l }); return <tr key={`${b.subjectId}|${b.level}`}>
          <td className="font-medium">{b.subject}</td><td>{b.level}</td><td><Num value={b.opening} href={h("opening")} /></td><td><Num value={b.joined} tone="up" href={h("joined")} /></td><td><Num value={b.left} tone="down" href={h("left")} /></td><td><Num value={b.closing} href={h("closing")} /></td></tr>; })}
        {!breakdown.length && <tr><td colSpan={6} className="ops-empty">No classes in this month.</td></tr>}
      </tbody></table></div>
    </section>

    <section className="ops-card overflow-hidden">
      <h2 className="ops-card-title">{month.slice(0, 4)} month by month<span className="ops-note">Start + new − left = end. Click a figure to open that month’s list.</span></h2>
      <div className="ops-scroll"><table className="ops-table ops-table-numeric ops-trend-table"><thead><tr><th>Month</th>{trend.map(t => <th key={t.month}><Link prefetch={false} className="ops-link" href={href({ month: t.month })}>{new Date(`${t.month}-01T00:00:00Z`).toLocaleString("en", { month: "short", timeZone: "UTC" }).replace("Sept", "Sep")}</Link></th>)}</tr></thead><tbody>
        <tr><th scope="row">Start</th>{trend.map(t => <td key={t.month}><Num value={t.opening} href={href({ month: t.month, list: "opening" })} /></td>)}</tr>
        <tr><th scope="row">New</th>{trend.map(t => <td key={t.month}><Num value={t.joined} tone="up" href={href({ month: t.month, list: "joined" })} /></td>)}</tr>
        <tr><th scope="row">Left</th>{trend.map(t => <td key={t.month}><Num value={t.left} tone="down" href={href({ month: t.month, list: "left" })} /></td>)}</tr>
        <tr className="font-semibold"><th scope="row">End</th>{trend.map(t => <td key={t.month}><Num value={t.closing} href={href({ month: t.month, list: "closing" })} /></td>)}</tr>
      </tbody></table></div>
      <p className="ops-note px-5 py-3 border-t border-border">Counts come from each student’s subjects and teachers, month by month. Ending a subject or changing a student’s status only affects the months after it.</p>
    </section>
  </>;
}
