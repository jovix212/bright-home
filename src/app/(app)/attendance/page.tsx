import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, hasPermission } from "@/lib/auth";
import { requireFeature } from "@/config/feature-guards";
import { PageHeader } from "@/components/PageHeader";
import { MonthYearPicker } from "@/components/form/DatePicker";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { monthName } from "@/lib/to-settle";
import { currentDate, currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth, eligibleMonth } from "@/lib/tuition-calculation";
import { attendanceSummary, SESSION_KIND_LABELS, type SessionKind } from "@/lib/attendance";
import { RegisterPicker, RegisterSheet } from "@/components/attendance/ClassRegister";
import { validIsoDate } from "@/lib/student-lifecycle";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  requireFeature("teachers");
  const user = await requireUser();
  const sp = await searchParams;
  const month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  let ownTeacherId: string | null = null;
  if (user.role === "TEACHER") {
    const own = await prisma.teacher.findUnique({ where: { userId: user.id } });
    if (!own) notFound();
    ownTeacherId = own.id;
  }
  const manager = !ownTeacherId && await hasPermission(user, "attendance.manage");
  if (!ownTeacherId && !manager && !(await hasPermission(user, "teacher.view"))) notFound();
  const teacherId = ownTeacherId ?? (sp.teacherId || "");
  const range = { gte: `${month}-01`, lt: `${shiftMonth(month, 1)}-01` };
  const [teachers, sessions, assignments] = await Promise.all([
    prisma.teacher.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, startMonth: true, endMonth: true } }),
    prisma.classSession.findMany({
      where: { date: range, ...(teacherId ? { OR: [{ teacherId }, { taughtById: teacherId }] } : {}) },
      include: { feePlan: { include: { subject: true } }, teacher: { select: { name: true } }, taughtBy: { select: { name: true } }, records: { select: { status: true } } },
      orderBy: [{ date: "desc" }, { startTime: "asc" }],
    }),
    prisma.teachingAssignment.findMany({ where: ownTeacherId ? { teacherId: ownTeacherId } : {}, include: { enrollment: { select: { feePlanId: true, startMonth: true, endMonth: true, feePlan: { select: { level: true, subject: { select: { name: true } } } } } } } }),
  ]);
  const classMap = new Map<string, { teacherId: string; feePlanId: string; label: string; students: number }>();
  for (const a of assignments) {
    if (!eligibleMonth(a.startMonth, a.endMonth, month) || !eligibleMonth(a.enrollment.startMonth, a.enrollment.endMonth, month)) continue;
    const key = `${a.teacherId}|${a.enrollment.feePlanId}`;
    const entry = classMap.get(key) ?? { teacherId: a.teacherId, feePlanId: a.enrollment.feePlanId, label: `${a.enrollment.feePlan.subject.name} · ${a.enrollment.feePlan.level}`, students: 0 };
    entry.students++; classMap.set(key, entry);
  }
  const classes = [...classMap.values()].sort((a, b) => a.label.localeCompare(b.label));
  const held = sessions.filter(s => s.status === "HELD");
  const summary = attendanceSummary(held.flatMap(s => s.records.map(r => ({ status: r.status, date: s.date }))));
  const replacements = held.filter(s => s.taughtById !== s.teacherId);
  const canRecord = manager || Boolean(ownTeacherId);
  const activeTeachers = teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month));
  const teacherName = teachers.find(t => t.id === teacherId)?.name;
  const today = currentDate().startsWith(month) ? currentDate() : `${month}-01`;
  // The register: class teacher, class and day come from the address, so choosing a class shows its students here.
  const registerTeachers = ownTeacherId ? [] : activeTeachers.filter(t => classes.some(c => c.teacherId === t.id)).map(t => ({ id: t.id, name: t.name }));
  const rTeacher = ownTeacherId ?? (registerTeachers.some(t => t.id === sp.rteacher) ? sp.rteacher! : registerTeachers[0]?.id ?? "");
  const rDate = validIsoDate(sp.rdate ?? "") && sp.rdate! <= currentDate() && sp.rdate!.startsWith(month) ? sp.rdate! : today;
  const rClass = classes.find(c => c.teacherId === rTeacher && c.feePlanId === sp.rclass);
  const savedLabel = (sp.saved ?? "").slice(0, 120);

  return <>
    <PageHeader wide title={ownTeacherId ? "My classes & attendance" : teacherName ? `Attendance · ${teacherName}` : "Attendance"}
      subtitle={`Choose a class and tick who came, all on this page. Attendance doesn’t change fees or pay.${manager ? " Teachers see only their own classes." : ""}`} />
    <div className="ops-page space-y-5">
      {savedLabel && <p role="status" className="ops-banner" data-tone="success">✓ Attendance saved for {savedLabel}.</p>}
      {canRecord && rClass && <RegisterSheet teacherId={rTeacher} feePlanId={rClass.feePlanId} date={rDate} label={rClass.label} manager={manager} replacementTeachers={activeTeachers.map(t => ({ id: t.id, name: t.name }))} doneHref={`/attendance?month=${month}&saved=${encodeURIComponent(`${rClass.label} on ${rDate}`)}`} />}
      <AutoSubmitForm className="ops-card p-4"><div className="ops-filter-row">
        <label className="ops-label ops-filter-wide">Month<MonthYearPicker label="Attendance month" name="month" defaultValue={month} required /></label>
        {!ownTeacherId && <label className="ops-label">Teacher<select className="ops-field" name="teacherId" defaultValue={teacherId}><option value="">All teachers</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      </div></AutoSubmitForm>
      <div className="ops-metrics att-metrics">
        {[["Classes held", held.length], ["Cancelled", sessions.length - held.length], ["Replacement classes", replacements.length], ["Attendance rate", summary.rate === null ? "—" : `${summary.rate}%`]].map(([label, value]) =>
          <div key={label} className="ops-metric"><p className="ops-metric-label">{label}</p><p className="ops-metric-value">{value}</p></div>)}
      </div>
      <div className={canRecord ? "ops-split att-split" : "att-split"}>
        <section className="ops-card overflow-hidden">
          <h2 className="ops-card-title">{sessions.length} {sessions.length === 1 ? "class" : "classes"} in {monthName(month)}<span className="ops-note">{summary.present} present · {summary.late} late · {summary.absent} absent · {summary.excused} excused</span></h2>
          <div className="ops-scroll"><table className="ops-table ops-table-stack ops-table-rows"><thead><tr><th>Date</th><th>Class</th><th>Teacher</th><th>Attendance</th></tr></thead><tbody>
            {sessions.map(s => <tr key={s.id}>
              <td className="tabular-nums whitespace-nowrap">{canRecord ? <Link className="ops-link font-medium" href={`/attendance/${s.id}`}>{dayLabel(s.date)}</Link> : <span className="font-medium">{dayLabel(s.date)}</span>}{s.startTime && <span className="block ops-note">{s.startTime}</span>}</td>
              <td data-label="Class">{s.feePlan.subject.name} · {s.feePlan.level}<span className="block ops-note">{SESSION_KIND_LABELS[s.kind as SessionKind] ?? s.kind}</span></td>
              <td data-label="Teacher">{s.taughtBy.name}{s.taughtById !== s.teacherId && <span className="block ops-note">Replacing {s.teacher.name}</span>}</td>
              <td data-label="Attendance">{s.status === "CANCELLED" ? <span className="ops-pill" data-tone="danger">Cancelled</span> : s.records.length ? <span className="ops-pill" data-tone={s.records.filter(r => r.status === "PRESENT" || r.status === "LATE").length / s.records.length >= 0.8 ? "success" : "warning"}>{s.records.filter(r => r.status === "PRESENT" || r.status === "LATE").length} of {s.records.length} came</span> : canRecord ? <Link className="ops-pill" data-tone="warning" href={`/attendance/${s.id}`}>Not marked · mark now</Link> : <span className="ops-pill" data-tone="warning">Not marked</span>}</td>
            </tr>)}
            {!sessions.length && <tr><td colSpan={4} className="ops-empty">No classes recorded for {month}.{canRecord ? " Use “Record a class” to start." : ""}</td></tr>}
          </tbody></table></div>
        </section>
        {canRecord && <section className="ops-card p-5 space-y-4 att-record">
          <div><h2 className="text-base font-semibold">Take attendance</h2><p className="ops-note">Choose the class; its students appear to mark. The list comes from this month’s teaching assignments.</p></div>
          <RegisterPicker month={month} classes={classes} teachers={registerTeachers} ownTeacherId={ownTeacherId} teacherId={rTeacher} feePlanId={rClass?.feePlanId ?? ""} date={rDate} />
        </section>}
      </div>
    </div>
  </>;
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00+08:00`).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" }).replace("Sept", "Sep");
}
