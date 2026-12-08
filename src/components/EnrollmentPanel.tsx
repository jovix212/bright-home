import { StudentProgression } from "./StudentProgression";
import { MonthYearPicker } from "@/components/form/DatePicker";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { saveEnrollment, removeEnrollment, stopEnrollment } from "@/app/actions/enrolments";
import { ConfirmSubmit } from "@/components/ConfirmDialog";
import { BillingActionForm } from "./BillingActionForm";
import { StudentSubjectPicker } from "./StudentSubjectPicker";
import { eligibleMonth, effectiveRate } from "@/lib/tuition-calculation";
import { formatRM } from "@/lib/format";
import { currentMonth } from "@/lib/teacher-calculation";

export async function EnrollmentPanel({ studentId, canManage, canProgress = false, month = currentMonth(), review = false, backPath }: { studentId: string; canManage: boolean; canProgress?: boolean; month?: string; review?: boolean; /** Where "Remove" returns to; defaults to the student's Subjects tab. */ backPath?: string }) {
  const [student, enrollments, plans] = await Promise.all([
    prisma.student.findUniqueOrThrow({ where: { id: studentId }, select: { active: true } }),
    prisma.studentEnrollment.findMany({ where: { studentId }, include: { feePlan: { include: { subject: true, rates: true } }, _count: { select: { items: true, attendance: true } } }, orderBy: [{ endMonth: "desc" }, { startMonth: "desc" }] }),
    canManage ? prisma.feePlan.findMany({ where: { active: true, subject: { active: true } }, include: { subject: true, rates: true }, orderBy: { label: "asc" } }) : Promise.resolve([]),
  ]);
  const current = enrollments.filter(e => eligibleMonth(e.startMonth, e.endMonth, month));
  const total = current.reduce((sum, e) => sum + (effectiveRate(e.feePlan.rates, month)?.amount ?? 0), 0);
  const complete = current.every(e => effectiveRate(e.feePlan.rates, month) !== undefined);
  return <section className="rounded-xl border border-border bg-surface overflow-hidden">
    <div className="px-5 py-4 border-b border-border flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Student subjects</h2><p className="text-xs text-muted mt-1">Subjects you assign here become this student’s monthly invoice lines.</p></div><div className="text-right"><div className="text-lg font-semibold tabular-nums">{complete ? <>{formatRM(total)}<span className="text-xs text-muted font-normal"> / month</span></> : "Fee review needed"}</div><p className="text-xs text-muted">{current.length} enrolled subjects · {month}</p></div></div>
    {enrollments.length ? <div className="overflow-x-auto"><table className="w-full text-sm ops-table-stack"><thead className="bg-surface-soft text-xs text-muted"><tr>{["Subject", "School level", "Monthly fee", "Enrolment", ...(canManage ? [""] : [])].map((h, i) => <th key={i} className="text-left font-medium px-5 py-3">{h}</th>)}</tr></thead><tbody>{enrollments.map(e => {
      const rate = effectiveRate(e.feePlan.rates, e.startMonth > month ? e.startMonth : month); const eligible = eligibleMonth(e.startMonth, e.endMonth, month);
      return <tr key={e.id} className="border-t border-border"><td className="px-5 py-3 font-medium">{e.feePlan.subject.name}</td><td className="px-5 py-3">{e.feePlan.level}</td><td className="px-5 py-3 tabular-nums">{rate ? formatRM(rate.amount) : "No fee set"}</td><td className="px-5 py-3"><span className={`text-xs ${eligible ? "text-success" : "text-muted"}`}>{eligible ? "Enrolled" : e.startMonth > month ? "Starts later" : "Ended"}</span><span className="block text-xs text-muted mt-1">{e.endMonth ? `${shortMonth(e.startMonth)} – ${shortMonth(prevMonth(e.endMonth))}` : `Since ${shortMonth(e.startMonth)}`}</span>{canManage && <details className="mt-2"><summary className="text-xs text-muted cursor-pointer">Change dates</summary><div className="py-3 min-w-52"><BillingActionForm action={saveEnrollment} label="Save dates"><input type="hidden" name="id" value={e.id} /><input type="hidden" name="studentId" value={studentId} /><input type="hidden" name="feePlanId" value={e.feePlanId} /><label className="block text-xs">Start month<MonthYearPicker label="Enrolment start" name="startMonth" defaultValue={e.startMonth} required className="w-full mt-1" /></label><label className="block text-xs">First month not billed<MonthYearPicker label="First month not billed" name="endMonth" defaultValue={e.endMonth ?? ""} className="w-full mt-1" /></label></BillingActionForm></div></details>}</td>
        {canManage && <td className="px-5 py-3 text-right align-top whitespace-nowrap">{/* One button per row, always with a confirm question. A subject that was never
            invoiced or marked in class is deleted; otherwise it is stopped so past invoices stay correct. */}
          {!e._count.items && !e._count.attendance
            ? <form action={removeEnrollment}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="studentId" value={studentId} />{backPath && <input type="hidden" name="back" value={backPath} />}
                <ConfirmSubmit message={`Delete ${e.feePlan.subject.name} · ${e.feePlan.level} from this student? It has never been invoiced, so nothing else changes.`} confirmLabel="Delete subject" className="ops-button-secondary ops-button-danger">Delete</ConfirmSubmit></form>
            : eligible && !e.endMonth ? <form action={stopEnrollment}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="studentId" value={studentId} /><input type="hidden" name="feePlanId" value={e.feePlanId} /><input type="hidden" name="startMonth" value={e.startMonth} /><input type="hidden" name="lastMonth" value={month} />{backPath && <input type="hidden" name="back" value={backPath} />}
                <ConfirmSubmit message={`Stop ${e.feePlan.subject.name} · ${e.feePlan.level} after ${shortMonth(month)}? It won’t be billed from ${shortMonth(nextMonth(month))}. Invoices already issued stay as they are.`} confirmLabel="Stop subject" className="ops-button-secondary ops-button-danger">Stop</ConfirmSubmit>
                <p className="text-[11px] text-muted mt-1">Already invoiced, so it is stopped, not deleted.</p></form>
            : null}</td>}</tr>;
    })}</tbody></table></div> : <div className="px-5 py-8"><p className="font-medium text-sm">No subjects assigned</p><p className="text-sm text-muted mt-1">Choose the student’s level and subjects below. New students start with no subject assignments.</p></div>}
    {!review && <div className="px-5 py-4 border-t border-border">{canManage ? <StudentSubjectPicker studentId={studentId} plans={plans} month={month} existing={enrollments} active={student.active} /> : <p className="text-xs text-muted">Only authorised staff can change subject assignments.</p>}</div>}
    {canProgress && student.active && <StudentProgression studentId={studentId} month={month} />}
    {canManage && !plans.length && <p className="px-5 pb-4 text-sm text-muted">Set prices in <Link href="/settings/subject-fees" className="text-brand-dark underline">Subject fees</Link> before assigning subjects.</p>}
  </section>;
}

function shortMonth(month: string) {
  return new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-MY", { month: "short", year: "numeric", timeZone: "UTC" }).replace("Sept", "Sep");
}
function nextMonth(month: string) {
  const d = new Date(`${month}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
}
/** End months are stored as the first month not billed; show the last month taught. */
function prevMonth(month: string) {
  const d = new Date(`${month}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}
