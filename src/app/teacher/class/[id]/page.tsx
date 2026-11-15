import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { FEATURES } from "@/config/features";
import { attendanceOnlyTeacher } from "@/lib/teacher-attendance-access";
import { sessionRoster } from "@/lib/attendance-server";
import { saveAttendance, setSessionCancelled } from "@/app/actions/attendance";
import { AttendanceSheet } from "@/components/attendance/AttendanceSheet";
import { SESSION_KIND_LABELS, type SessionKind } from "@/lib/attendance";

export const metadata: Metadata = { title: "Mark attendance", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** One class for the attendance-only teacher sign-in: tick who came, or cancel the class. */
export default async function TeacherClassPage({ params }: { params: Promise<{ id: string }> }) {
  if (!FEATURES.teachers) notFound();
  const [{ id }, teacher] = await Promise.all([params, attendanceOnlyTeacher()]);
  if (!teacher) redirect("/teacher");
  const session = await prisma.classSession.findUnique({ where: { id }, include: {
    feePlan: { include: { subject: true } }, teacher: { select: { name: true } }, taughtBy: { select: { name: true } },
    records: { include: { student: { select: { name: true, studentCode: true } } } },
  } });
  // Another teacher's class looks the same as one that does not exist.
  if (!session || (session.teacherId !== teacher.id && session.taughtById !== teacher.id)) notFound();
  const roster = await sessionRoster(session.teacherId, session.feePlanId, session.date);
  const recorded = new Map(session.records.map(r => [r.studentId, r]));
  const rows = [
    ...roster.map(s => ({ studentId: s.studentId, name: s.name, code: s.studentCode, status: recorded.get(s.studentId)?.status ?? "", note: recorded.get(s.studentId)?.note ?? "", onRoster: true })),
    ...session.records.filter(r => !roster.some(s => s.studentId === r.studentId)).map(r => ({ studentId: r.studentId, name: r.student.name, code: r.student.studentCode, status: r.status, note: r.note ?? "", onRoster: false })),
  ];
  const cancelled = session.status === "CANCELLED";
  const dateLabel = new Date(`${session.date}T00:00:00Z`).toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return <main className="parent-shell teacher-attend">
    <header className="parent-header teacher-attend-head">
      <div><p className="parent-org">{dateLabel}{session.startTime ? ` · ${session.startTime}` : ""} · {SESSION_KIND_LABELS[session.kind as SessionKind] ?? session.kind}</p><h1>{session.feePlan.subject.name} · {session.feePlan.level}</h1></div>
      <Link className="ops-button-secondary" href={`/teacher?month=${session.date.slice(0, 7)}`}>All my classes</Link>
    </header>
    {cancelled && <div className="ops-banner" data-tone="danger"><span className="ops-pill" data-tone="danger">Cancelled</span><span className="flex-1">{session.note ?? "This class was cancelled."}</span></div>}
    {session.taughtById !== session.teacherId && <p className="ops-note">Class teacher {session.teacher.name} · taught by {session.taughtBy.name} (replacement)</p>}
    <section className="parent-card teacher-attend-body ops-attendance-form"><AttendanceSheet sessionId={session.id} rows={rows} action={saveAttendance} disabled={cancelled} fromTeacherPage /></section>
    <section className="parent-card teacher-attend-body">
      <form action={setSessionCancelled} className="space-y-3">
        <input type="hidden" name="sessionId" value={session.id} />
        <input type="hidden" name="via" value="teacher" />
        <input type="hidden" name="cancel" value={cancelled ? "no" : "yes"} />
        {!cancelled && <label className="block"><span className="ops-field-label">Cancel this class</span><input name="reason" className="ops-field" placeholder="Reason, e.g. teacher unwell" /></label>}
        <button className={`ops-button-secondary ${cancelled ? "" : "ops-button-danger"}`}>{cancelled ? "Restore class" : "Mark class as cancelled"}</button>
      </form>
    </section>
  </main>;
}
