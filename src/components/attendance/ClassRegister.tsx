import { prisma } from "@/lib/db";
import { sessionRoster } from "@/lib/attendance-server";
import { recordClassAttendance } from "@/app/actions/attendance";
import { SESSION_KINDS, SESSION_KIND_LABELS } from "@/lib/attendance";
import { AutoSubmitForm } from "@/components/operations/AutoSubmitForm";
import { DatePicker } from "@/components/form/DatePicker";
import { AttendanceSheet } from "./AttendanceSheet";

type ClassOption = { teacherId: string; feePlanId: string; label: string; students: number };

/** Pick a class and its students appear here to mark (Leo, 28 Nov: one page, no "create class"
 *  step, no start time). The choice lives in the address (rteacher, rclass, rdate), so the list
 *  is built on the server from that month's teaching assignments. */
export function RegisterPicker({ month, classes, teachers, ownTeacherId, teacherId, feePlanId, date }: {
  month: string; classes: ClassOption[]; teachers: { id: string; name: string }[]; ownTeacherId: string | null;
  teacherId: string; feePlanId: string; date: string;
}) {
  const options = classes.filter(c => c.teacherId === teacherId);
  return <AutoSubmitForm className="space-y-3">
    <input type="hidden" name="month" value={month} />
    {!ownTeacherId && <label className="ops-label">Class teacher<select className="ops-field" name="rteacher" defaultValue={teacherId}>{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
    <label className="ops-label">Class<select className="ops-field" name="rclass" defaultValue={options.some(o => o.feePlanId === feePlanId) ? feePlanId : ""}>
      <option value="">{options.length ? "Choose a class" : "No assigned classes this month"}</option>
      {options.map(o => <option key={o.feePlanId} value={o.feePlanId}>{o.label} · {o.students} {o.students === 1 ? "student" : "students"}</option>)}</select></label>
    <div><span className="ops-field-label">Day of the class</span><DatePicker label="Class date" name="rdate" defaultValue={date} required past /></div>
  </AutoSubmitForm>;
}

export async function RegisterSheet({ teacherId, feePlanId, date, label, manager, replacementTeachers = [], viaTeacher = false, doneHref }: {
  teacherId: string; feePlanId: string; date: string; label: string; manager: boolean;
  replacementTeachers?: { id: string; name: string }[]; viaTeacher?: boolean; doneHref: string;
}) {
  const [roster, existing] = await Promise.all([
    sessionRoster(teacherId, feePlanId, date),
    prisma.classSession.findFirst({ where: { teacherId, feePlanId, date }, orderBy: { createdAt: "asc" }, include: { records: { include: { student: { select: { name: true, studentCode: true } } } } } }),
  ]);
  const recorded = new Map((existing?.records ?? []).map(r => [r.studentId, r]));
  const rows = [
    ...roster.map(s => ({ studentId: s.studentId, name: s.name, code: s.studentCode, status: recorded.get(s.studentId)?.status ?? "", note: recorded.get(s.studentId)?.note ?? "", onRoster: true })),
    ...(existing?.records ?? []).filter(r => !roster.some(s => s.studentId === r.studentId)).map(r => ({ studentId: r.studentId, name: r.student.name, code: r.student.studentCode, status: r.status, note: r.note ?? "", onRoster: false })),
  ];
  const cancelled = existing?.status === "CANCELLED";
  return <section className="ops-card p-5 space-y-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-base font-semibold">{label}</h2>
      <p className="ops-note">{new Date(`${date}T00:00:00Z`).toLocaleDateString("en-MY", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} · {rows.length} {rows.length === 1 ? "student" : "students"}{existing && !cancelled ? " · already marked, saving updates it" : ""}</p></div>
    {cancelled && <p className="ops-banner" data-tone="danger">This class was cancelled for that day.</p>}
    <AttendanceSheet sessionId={existing?.id ?? ""} rows={rows} action={recordClassAttendance} disabled={cancelled} fromTeacherPage={viaTeacher} doneHref={doneHref}
      hidden={{ teacherId, feePlanId, date, startTime: "" }}
      extraFields={existing ? undefined : <details className="ops-note"><summary className="cursor-pointer">More options: class type{manager ? ", replacement teacher" : ""}, note</summary>
        <div className="grid gap-3 pt-3 sm:grid-cols-2">
          <label className="ops-label">Type<select name="kind" className="ops-field" defaultValue="REGULAR">{SESSION_KINDS.filter(k => k !== "REPLACEMENT").map(k => <option key={k} value={k}>{SESSION_KIND_LABELS[k]}</option>)}</select></label>
          {manager && <label className="ops-label">Taught by a replacement teacher?<select name="taughtById" className="ops-field" defaultValue=""><option value="">No, the class teacher taught it</option>{replacementTeachers.filter(t => t.id !== teacherId).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <span className="ops-note">The replacement signs in with their own Teacher ID. The class shows on both statements; pay is not moved automatically, so add an adjustment if needed.</span></label>}
          <label className="ops-label sm:col-span-2">Note<input name="note" className="ops-field" placeholder="e.g. Moved from Tuesday because of public holiday" /></label>
        </div></details>} />
  </section>;
}
