import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { appIdentity } from "@/lib/org";
import { FEATURES } from "@/config/features";
import { attendanceOnlyTeacher, ATTEND_HOURS } from "@/lib/teacher-attendance-access";
import { currentDate, currentMonth, shiftMonth } from "@/lib/teacher-calculation";
import { validMonth, eligibleMonth } from "@/lib/tuition-calculation";
import { monthName } from "@/lib/to-settle";
import { SESSION_KIND_LABELS, type SessionKind } from "@/lib/attendance";
import { RegisterPicker, RegisterSheet } from "@/components/attendance/ClassRegister";
import { validIsoDate } from "@/lib/student-lifecycle";
import { endTeacherAttendance } from "@/app/actions/teacher-attendance";
import { TeacherAttendanceForm } from "./TeacherAttendanceForm";

export const metadata: Metadata = { title: "Mark attendance", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/**
 * Public page for teachers: Teacher ID + mobile number opens their own classes for marking
 * attendance, and nothing else. Pay and student details stay behind the password sign-in.
 */
export default async function TeacherAttendancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!FEATURES.teachers) notFound();
  const [org, teacher, sp] = await Promise.all([prisma.orgSettings.findUnique({ where: { id: 1 } }), attendanceOnlyTeacher(), searchParams]);
  const { appName, appInitials } = appIdentity(org ?? { name: "", appName: "", appInitials: "" });
  const header = <header className="parent-header">
    {/* eslint-disable-next-line @next/next/no-img-element -- logos are stored as data URLs */}
    {org?.logoUrl ? <img src={org.logoUrl} alt="" className="parent-logo" /> : <span className="parent-initials">{appInitials}</span>}
    <div><p className="parent-org">{org?.name || appName}</p><h1>{teacher ? "My classes & attendance" : "Mark attendance"}</h1></div>
  </header>;

  if (!teacher) return <main className="parent-shell parent-lookup">
    {header}
    <section className="parent-card parent-lookup-card">
      <p className="parent-lookup-intro">Enter your Teacher ID and your mobile number to record your classes and tick who came.</p>
      <TeacherAttendanceForm />
    </section>
    <p className="parent-foot">This page is for attendance only. To see your students and pay, <Link href="/login">sign in with your password</Link>.</p>
  </main>;

  const thisMonth = currentMonth();
  const month = validMonth(sp.month ?? "") && sp.month! <= thisMonth ? sp.month! : thisMonth;
  const [sessions, assignments] = await Promise.all([
    prisma.classSession.findMany({
      where: { date: { gte: `${month}-01`, lt: `${shiftMonth(month, 1)}-01` }, OR: [{ teacherId: teacher.id }, { taughtById: teacher.id }] },
      include: { feePlan: { include: { subject: true } }, teacher: { select: { name: true } }, records: { select: { status: true } } },
      orderBy: [{ date: "desc" }, { startTime: "asc" }],
    }),
    prisma.teachingAssignment.findMany({ where: { teacherId: teacher.id }, include: { enrollment: { select: { feePlanId: true, startMonth: true, endMonth: true, feePlan: { select: { level: true, subject: { select: { name: true } } } } } } } }),
  ]);
  const classMap = new Map<string, { teacherId: string; feePlanId: string; label: string; students: number }>();
  for (const a of assignments) {
    if (!eligibleMonth(a.startMonth, a.endMonth, month) || !eligibleMonth(a.enrollment.startMonth, a.enrollment.endMonth, month)) continue;
    const entry = classMap.get(a.enrollment.feePlanId) ?? { teacherId: teacher.id, feePlanId: a.enrollment.feePlanId, label: `${a.enrollment.feePlan.subject.name} · ${a.enrollment.feePlan.level}`, students: 0 };
    entry.students++; classMap.set(a.enrollment.feePlanId, entry);
  }
  const classes = [...classMap.values()].sort((a, b) => a.label.localeCompare(b.label));
  const today = currentDate().startsWith(month) ? currentDate() : `${month}-01`;
  const rDate = validIsoDate(sp.rdate ?? "") && sp.rdate! <= currentDate() && sp.rdate!.startsWith(month) ? sp.rdate! : today;
  const rClass = classes.find(c => c.feePlanId === sp.rclass);
  const savedLabel = (sp.saved ?? "").slice(0, 120);
  const came = (records: { status: string }[]) => records.filter(r => r.status === "PRESENT" || r.status === "LATE").length;

  return <main className="parent-shell teacher-attend">
    {header}
    <div className="teacher-attend-bar">
      <p><strong>{teacher.name}</strong>{teacher.teacherCode && <span className="ops-note"> · Teacher ID {teacher.teacherCode}</span>}</p>
      <form action={endTeacherAttendance}><button className="ops-button-secondary">Sign out</button></form>
    </div>
    <section className="parent-card teacher-attend-card">
      <div><h2>Take attendance</h2></div>
      <div className="teacher-attend-body">
        {savedLabel && <p role="status" className="ops-banner" data-tone="success">✓ Attendance saved for {savedLabel}.</p>}
        <p className="ops-note">Choose your class; your students appear below to tick. Today is filled in, change the day only for a past class.</p>
        <RegisterPicker month={month} classes={classes} teachers={[]} ownTeacherId={teacher.id} teacherId={teacher.id} feePlanId={rClass?.feePlanId ?? ""} date={rDate} />
      </div>
    </section>
    {rClass && <RegisterSheet teacherId={teacher.id} feePlanId={rClass.feePlanId} date={rDate} label={rClass.label} manager={false} viaTeacher doneHref={`/teacher?month=${month}&saved=${encodeURIComponent(`${rClass.label} on ${rDate}`)}`} />}
    <section className="parent-card">
      <h2>{sessions.length} {sessions.length === 1 ? "class" : "classes"} in {monthName(month)}</h2>
      <ul>
        {sessions.map(s => <li key={s.id}><Link href={`/teacher/class/${s.id}`}>
          <span><strong>{dayLabel(s.date)}{s.startTime && ` · ${s.startTime}`}</strong><span className="block ops-note">{s.feePlan.subject.name} · {s.feePlan.level} · {SESSION_KIND_LABELS[s.kind as SessionKind] ?? s.kind}{s.teacherId !== teacher.id && ` · replacing ${s.teacher.name}`}</span></span>
          {s.status === "CANCELLED" ? <span className="ops-pill" data-tone="danger">Cancelled</span>
            : s.records.length ? <span className="ops-pill" data-tone={came(s.records) / s.records.length >= 0.8 ? "success" : "warning"}>{came(s.records)} of {s.records.length} came</span>
            : <span className="ops-pill" data-tone="warning">Not marked</span>}
        </Link></li>)}
      </ul>
      {!sessions.length && <p className="parent-muted">No classes recorded for {monthName(month)} yet.</p>}
      <p className="parent-muted teacher-attend-months">
        <Link href={`/teacher?month=${shiftMonth(month, -1)}`}>Earlier: {monthName(shiftMonth(month, -1))}</Link>
        {month < thisMonth && <Link href={`/teacher?month=${shiftMonth(month, 1)}`}>Later: {monthName(shiftMonth(month, 1))}</Link>}
      </p>
    </section>
    <p className="parent-foot">This page is for attendance only and closes after {ATTEND_HOURS} hours. To see your students and pay, <Link href="/login">sign in with your password</Link>.</p>
  </main>;
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00+08:00`).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kuala_Lumpur" }).replace("Sept", "Sep");
}
