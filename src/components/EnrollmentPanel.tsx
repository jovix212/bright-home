import Link from "next/link";
import { prisma } from "@/lib/db";
import { saveEnrollment } from "@/app/actions/enrolments";
import { BillingActionForm } from "./BillingActionForm";
import { formatRM } from "@/lib/format";

const input = "w-full px-3 py-2 rounded-lg border border-border bg-[var(--surface)] text-sm";
export async function EnrollmentPanel({ studentId, canManage }: { studentId: string; canManage: boolean }) {
  const [enrollments, plans] = await Promise.all([
    prisma.studentEnrollment.findMany({ where: { studentId }, include: { feePlan: true }, orderBy: { startMonth: "desc" } }),
    canManage ? prisma.feePlan.findMany({ where: { active: true, subject: { active: true } }, include: { rates: { orderBy: { effectiveMonth: "desc" } } }, orderBy: { label: "asc" } }) : Promise.resolve([]),
  ]);
  return <section className="rounded-2xl border border-border bg-[var(--surface)] p-5 space-y-4">
    <h2 className="font-medium">Subject price tags</h2>
    <p className="text-sm text-[var(--muted)]">Whole-month enrolments. End month is the first month not billed. Issued invoices keep their original prices.</p>
    {enrollments.map(e => <div key={e.id} className="border-t border-border pt-3">
      <p className="font-medium">{e.feePlan.label}</p>
      {canManage ? <BillingActionForm action={saveEnrollment} label="Save enrolment dates">
        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="studentId" value={studentId} /><input type="hidden" name="feePlanId" value={e.feePlanId} />
        <div className="grid grid-cols-2 gap-3"><label>Start month<input aria-label="Start month" type="month" name="startMonth" defaultValue={e.startMonth} required className={input} /></label><label>End month (exclusive)<input aria-label="End month" type="month" name="endMonth" defaultValue={e.endMonth ?? ""} className={input} /></label></div>
      </BillingActionForm> : <p className="text-sm">{e.startMonth} → {e.endMonth ?? "ongoing"}</p>}
    </div>)}
    {!enrollments.length && <p className="text-sm text-[var(--muted)]">No subject tags assigned yet.</p>}
    {canManage && <BillingActionForm action={saveEnrollment} label="Assign subject">
      <input type="hidden" name="studentId" value={studentId} />
      <label className="block text-sm">Price tag<select name="feePlanId" required className={input}><option value="">Choose a price tag</option>{plans.map(p => <option key={p.id} value={p.id}>{p.label}{p.rates[0] ? ` · latest ${formatRM(p.rates[0].amount)} from ${p.rates[0].effectiveMonth}` : " · no rate yet"}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3"><label>Start month<input type="month" name="startMonth" required className={input} /></label><label>End month (optional)<input type="month" name="endMonth" className={input} /></label></div>
      <Link href="/settings/subject-fees" className="block text-sm underline">Manage subject prices</Link>
    </BillingActionForm>}
  </section>;
}
