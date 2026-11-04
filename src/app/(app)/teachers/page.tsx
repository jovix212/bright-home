import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hasPermission } from "@/lib/auth";
import { teacherViewer } from "@/lib/teacher-access";
import { teacherInclude, teacherMonth } from "@/lib/teacher-service";
import { currentMonth } from "@/lib/teacher-calculation";
import { validMonth, eligibleMonth } from "@/lib/tuition-calculation";
import { formatRM, formatBillingMonth } from "@/lib/format";
import { PageHeader } from "@/components/PageHeader";
import { PeriodFilter } from "@/components/operations/PeriodFilter";
import { TeacherProfileForm } from "@/components/operations/TeacherProfileForm";

export default async function TeachersPage({ searchParams }: { searchParams: Promise<{ month?: string; account?: string; add?: string }> }) {
  const access = await teacherViewer();
  const sp = await searchParams, month = validMonth(sp.month ?? "") ? sp.month! : currentMonth();
  if (access.ownId) redirect(`/teachers/${access.ownId}?month=${month}`);
  const canManageLogin = await hasPermission(access.user, "user.manage");
  const [teachers, pendingAccounts, subjects] = await Promise.all([
    prisma.teacher.findMany({ include: teacherInclude, orderBy: { name: "asc" } }),
    access.canManage && canManageLogin ? prisma.user.findMany({ where: { role: "TEACHER", teacherProfile: null }, select: { id: true, name: true, email: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    access.canManage ? prisma.subject.findMany({ where: { active: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
  ]);
  const existingAccount = pendingAccounts.find(a => a.id === sp.account);
  const rows = teachers.filter(t => eligibleMonth(t.startMonth, t.endMonth, month)).map(t => {
    const now = teacherMonth(t, month);
    return { teacher: t, now };

  });
  const total = rows.reduce((s, r) => s + r.now.payable, 0), gaps = rows.filter(r => r.now.issues.length).length;
  return <><PageHeader wide title="Teachers" subtitle="Monthly teaching workload, pay rules and collection reconciliation" actions={<div className="flex flex-wrap gap-2"><Link className="ops-button-secondary" href={`/teachers/pay?view=month&month=${month}`}>Monthly pay</Link>{access.canAssign && <Link className="ops-button-secondary" href={`/teachers/assignments?month=${month}`}>Assign students in bulk</Link>}{access.canManage && <Link className="ops-button-secondary" href={`/teachers?month=${month}&add=1#add-teacher`}>Add teacher</Link>}</div>} />
    <div className="ops-page space-y-5"><PeriodFilter month={month} />
      <div className="ops-metrics"><Metric label="Teaching this month" value={String(rows.length)} /><Metric label="Students taught" value={String(new Set(rows.flatMap(r => r.now.lines.map(l => l.studentId))).size)} /><Metric label={gaps ? "Calculated earnings · setup incomplete" : month > currentMonth() ? "Projected teacher earnings" : "Teacher earnings"} value={formatRM(total)} /><Metric label="Teachers needing setup" value={String(gaps)} /></div>
      <section className="ops-card overflow-hidden"><h2 className="ops-card-title">{formatBillingMonth(month, new Date())}<span className="ops-note">Counts use subject enrolments</span></h2><div className="ops-scroll"><table className="ops-table min-w-[740px]"><thead><tr><th>Teacher</th><th>Pay basis</th><th>Students</th><th>Subjects</th><th>Earnings</th><th>Statement</th></tr></thead><tbody>{rows.map(({ teacher, now }) => <tr key={teacher.id}><td><Link className="ops-link font-medium" href={`/teachers/${teacher.id}?month=${month}`}>{teacher.name}</Link></td><td>{now.mode === "SALARY" ? "Monthly salary" : now.mode === "COMMISSION" ? "Subject commission" : "Needs setup"}</td><td>{now.students}</td><td><div className="flex flex-wrap gap-1.5">{teacher.subjectTags.map(tag => <span className="rounded-md bg-[var(--brand-soft)] px-2 py-1 text-xs font-medium" key={tag.subjectId} title={tag.subject.name}>{tag.subject.code}</span>)}{!teacher.subjectTags.length && <span className="ops-note">No subjects tagged</span>}</div></td><td>{now.issues.length ? <Link className="ops-link" href={`/teachers/${teacher.id}?month=${month}&tab=rules`}>Complete setup</Link> : formatRM(now.payable)}</td><td><Link className="ops-link" href={`/teachers/${teacher.id}?month=${month}&tab=statement`} title={`View ${teacher.name}'s statement for ${month}`}>{now.approved?.settlement ? "Settled" : now.approved ? "Approved" : "Preview"}</Link></td></tr>)}{!rows.length && <tr><td colSpan={6} className="ops-empty">No teachers set up for this month.{access.canManage && " Add a teacher below, then assign their subjects and students."}</td></tr>}</tbody></table></div></section>
      {pendingAccounts.length > 0 && <section className="ops-card p-5 space-y-3"><h2 className="font-semibold text-sm">Finish existing teacher setup</h2><p className="ops-note">These accounts were created before teacher setup was combined. Complete their teaching and pay details here once.</p><div className="flex flex-wrap gap-3">{pendingAccounts.map(a => <Link className="ops-button-secondary" key={a.id} href={`/teachers?month=${month}&account=${a.id}#add-teacher`}>{a.name} · finish setup</Link>)}</div></section>}
      {access.canManage && <details id="add-teacher" className="ops-card p-5" open={!teachers.length || Boolean(existingAccount) || sp.add === "1"}><summary className="cursor-pointer font-medium text-sm">{existingAccount ? `Complete setup · ${existingAccount.name}` : "Add teacher"}</summary><div className="pt-5 max-w-3xl"><TeacherProfileForm key={existingAccount?.id ?? "new"} month={month} existingAccount={existingAccount} canManageLogin={canManageLogin} subjects={subjects} /></div></details>}
      {teachers.some(t => !eligibleMonth(t.startMonth, t.endMonth, month)) && <details className="ops-card p-5"><summary className="text-sm cursor-pointer">Teachers outside the selected month</summary><div className="flex flex-wrap gap-4 pt-4">{teachers.filter(t => !eligibleMonth(t.startMonth, t.endMonth, month)).map(t => <Link key={t.id} className="ops-link text-sm" href={`/teachers/${t.id}?month=${month}&tab=details`}>{t.name}</Link>)}</div></details>}
    </div></>;
}
function Metric({ label, value }: { label: string; value: string }) { return <div className="ops-metric"><p className="ops-metric-label">{label}</p><p className="ops-metric-value">{value}</p></div>; }
