import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/PageHeader";
import { attendanceActor, sessionRoster } from "@/lib/attendance-server";
import { saveAttendance, setSessionCancelled } from "@/app/actions/attendance";
import { AttendanceSheet } from "@/components/attendance/AttendanceSheet";
import { SESSION_KIND_LABELS, type SessionKind } from "@/lib/attendance";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let actor;
  try { actor = await attendanceActor(); } catch { notFound(); }
  // The attendance-only sign-in has its own pages; it never opens the staff workspace.
  if (actor.limited) redirect(`/teacher/class/${id}`);
  const session = await prisma.classSession.findUnique({ where: { id }, include: {
    feePlan: { include: { subject: true } }, teacher: { select: { name: true } }, taughtBy: { select: { name: true } },
    records: { include: { student: { select: { name: true, studentCode: true } } } },
  } });
  if (!session) notFound();
  if (!actor.manager && session.teacherId !== actor.ownTeacherId && session.taughtById !== actor.ownTeacherId) notFound();
  const roster = await sessionRoster(session.teacherId, session.feePlanId, session.date);
  const recorded = new Map(session.records.map(r => [r.studentId, r]));
  const rows = [
    ...roster.map(s => ({ studentId: s.studentId, name: s.name, code: s.studentCode, status: recorded.get(s.studentId)?.status ?? "", note: recorded.get(s.studentId)?.note ?? "", onRoster: true })),
    ...session.records.filter(r => !roster.some(s => s.studentId === r.studentId)).map(r => ({ studentId: r.studentId, name: r.student.name, code: r.student.studentCode, status: r.status, note: r.note ?? "", onRoster: false })),
  ];
  const cancelled = session.status === "CANCELLED";
  const dateLabel = new Date(`${session.date}T00:00:00Z`).toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return <>
    <PageHeader wide title={`${session.feePlan.subject.name} · ${session.feePlan.level}`}
      subtitle={`${dateLabel}${session.startTime ? ` · ${session.startTime}` : ""} · ${SESSION_KIND_LABELS[session.kind as SessionKind] ?? session.kind}`}
      actions={<Link className="ops-button-secondary" href={`/attendance?month=${session.date.slice(0, 7)}`}>All classes</Link>} />
    <div className="ops-page space-y-5">
      {cancelled && <div className="ops-banner" data-tone="danger"><span className="ops-pill" data-tone="danger">Cancelled</span><span className="flex-1">{session.note ?? "This class was cancelled."}</span></div>}
      <div className="ops-split">
        <section className="ops-card p-5 ops-attendance-form"><AttendanceSheet sessionId={session.id} rows={rows} action={saveAttendance} disabled={cancelled} /></section>
        <aside className="ops-card p-5 space-y-4 ops-sticky-aside">
          <dl className="ops-facts">
            <div><dt>Class teacher</dt><dd>{session.teacher.name}</dd></div>
            <div><dt>Taught by</dt><dd>{session.taughtBy.name}{session.taughtById !== session.teacherId && <span className="ops-pill ml-2" data-tone="info">Replacement</span>}</dd></div>
            <div><dt>On roster</dt><dd>{roster.length} {roster.length === 1 ? "student" : "students"}</dd></div>
            {session.note && !cancelled && <div className="ops-facts-wide"><dt>Note</dt><dd>{session.note}</dd></div>}
          </dl>
          <form action={setSessionCancelled} className="space-y-3 border-t border-border pt-4">
            <input type="hidden" name="sessionId" value={session.id} />
            <input type="hidden" name="cancel" value={cancelled ? "no" : "yes"} />
            {!cancelled && <label className="block"><span className="ops-field-label">Cancel this class</span><input name="reason" className="ops-field" placeholder="Reason, e.g. teacher unwell" /></label>}
            <button className={`ops-button-secondary ${cancelled ? "" : "ops-button-danger"}`}>{cancelled ? "Restore class" : "Mark class as cancelled"}</button>
          </form>
        </aside>
      </div>
    </div>
  </>;
}
